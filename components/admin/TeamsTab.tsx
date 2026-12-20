'use client'
import { useEffect, useState } from 'react'
import type { AdminOverview } from '@/lib/api-types'
import { api } from '../api'
import { Message, useAction } from './useAction'
import { useConfirm } from './useConfirm'

interface Props {
  data: AdminOverview
  refresh: () => void
}

function RegistrationDetails({ teamId, emergencyFlag, flagCreatedAt, incidents }: { teamId: string; emergencyFlag?: boolean; flagCreatedAt?: string | null; incidents?: { id: string; category: string; route: string; occurredAt: string; recoveredAt: string | null; signals: string[] }[] }) {
  const [members, setMembers] = useState<{ fullName: string; usn: string; isLeader: boolean }[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { api<{ teams: { id: string; members: { fullName: string; usn: string; isLeader: boolean }[] }[] }>('/api/admin/teams').then((result) => setMembers(result.teams.find((team) => team.id === teamId)?.members ?? [])).catch((err) => setError(err instanceof Error ? err.message : 'Could not load member details.')) }, [teamId])
  if (error) return <p className="mt-2 text-xs text-danger">{error}</p>
  if (!members) return <p className="mt-2 text-xs text-dim">Loading registered members…</p>
  return (
    <div className="mt-2 space-y-2 text-xs text-dim">
      <ul className="space-y-1">
        {members.map((member) => (
          <li key={member.usn}>
            {member.isLeader ? '★ ' : ''}{member.fullName} · <span className="font-mono text-cyan">{member.usn}</span>
          </li>
        ))}
      </ul>
      {emergencyFlag && (
        <div className="rounded border border-danger/40 bg-danger/10 p-2 text-danger">
          <strong>🔴 Active Emergency Flag</strong> {flagCreatedAt ? `(Since ${new Date(flagCreatedAt).toLocaleTimeString()})` : ''}
        </div>
      )}
      {incidents && incidents.length > 0 && (
        <div className="space-y-1">
          <p className="font-bold text-accent">Incident History:</p>
          {incidents.map((inc) => (
            <div key={inc.id} className="rounded bg-bg2 p-1.5 flex items-center justify-between">
              <span>{inc.category} · {new Date(inc.occurredAt).toLocaleTimeString()}</span>
              <span className={inc.recoveredAt ? 'text-accent' : 'text-amber'}>{inc.recoveredAt ? 'Recovered' : 'Unresolved'}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString() : '-')

export function TeamsTab({ data, refresh }: Props) {
  const adjust = useAction(refresh)
  const remove = useAction(refresh)
  const { ask, dialog } = useConfirm()
  const [teamId, setTeamId] = useState('')
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null)
  const [delta, setDelta] = useState('')
  const [reason, setReason] = useState('')
  const beforeStart = data.event.status === 'not_started'

  return (
    <div className="space-y-5">
      <section className="panel p-5">
        <h2 className="panel-title mb-3">Manual point adjustment (reason required, always logged)</h2>
        <form
          className="grid gap-3 lg:grid-cols-[14rem_9.5rem_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            void adjust
              .run(
                () => api('/api/admin/adjust', { method: 'POST', body: { teamId, delta: Number(delta), reason } }),
                () => `Adjusted ${data.teams.find((t) => t.id === teamId)?.name ?? 'team'} by ${Number(delta) > 0 ? '+' : ''}${delta}.`,
              )
              .then((r) => {
                if (r) {
                  setDelta('')
                  setReason('')
                }
              })
          }}
        >
          <select className="input" value={teamId} onChange={(e) => setTeamId(e.target.value)} required aria-label="Team">
            <option value="">Choose team...</option>
            {data.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <input className="input" type="number" step={1} placeholder="+/- pts" value={delta} onChange={(e) => setDelta(e.target.value)} required aria-label="Points" />
          <input className="input !font-sans" placeholder="Reason, e.g. Wi-Fi outage cost them 4 minutes" minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} required aria-label="Reason" />
          <button className="btn btn-primary" disabled={adjust.busy || !teamId || !delta || reason.trim().length < 3}>
            Apply
          </button>
        </form>
        <Message message={adjust.message} />
      </section>

      <section className="panel p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="panel-title">Teams, hint usage &amp; tab-switch signals</h2>
          <span className="text-sm text-dim">Soft signals only - nothing here changes a score by itself.</span>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>#</th>
                <th>Team</th>
                <th>Members</th>
                <th className="text-right">Score</th>
                <th className="text-center">Hints</th>
                <th className="text-center" title="Window lost focus / tab hidden">
                  Blur · Hidden
                </th>
                <th>Last away</th>
                {data.challenges.map((c) => (
                  <th key={c.id} className="!px-1 text-center" title={`${c.order}. ${c.title}`}>
                    {c.order}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {data.teams.map((t) => (
                <tr key={t.id}>
                  <td className="font-mono text-dim">{t.rank}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <button className="text-left font-bold hover:text-accent" onClick={() => setExpandedTeam(expandedTeam === t.id ? null : t.id)}>{t.name}</button>
                      {t.emergencyFlag && (
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full bg-[#FF5C70] shadow-[0_0_8px_rgba(255,92,112,0.8)] animate-pulse flex-shrink-0"
                          title="EMERGENCY FLAG — ORGANIZER ACTION REQUIRED"
                          aria-label="EMERGENCY FLAG — ORGANIZER ACTION REQUIRED"
                        />
                      )}
                    </div>
                    {expandedTeam === t.id ? <RegistrationDetails teamId={t.id} emergencyFlag={t.emergencyFlag} flagCreatedAt={t.emergencyFlagCreatedAt} incidents={t.incidents} /> : <div className="text-xs text-dim">{t.members.length} registered member{t.members.length === 1 ? '' : 's'} {t.emergencyFlag ? '· 🔴 Flagged' : ''} · click to inspect</div>}
                  </td>
                  <td className="font-mono text-sm text-cyan">{t.members.length}</td>
                  <td className="text-right font-mono text-lg font-bold text-accent">{t.score}</td>
                  <td className="text-center font-mono">{t.hintsUsed}</td>
                  <td className={`text-center font-mono ${t.blur + t.hidden >= 10 ? 'font-bold text-amber' : 'text-dim'}`}>
                    {t.blur} · {t.hidden}
                  </td>
                  <td className="font-mono text-xs text-dim">{when(t.lastFocusAt)}</td>
                  {data.challenges.map((c) => {
                    const p = t.progress[c.id]
                    return (
                      <td key={c.id} className="!px-1 text-center font-mono text-sm" title={`${c.title}: ${p?.solved ? 'solved' : 'unsolved'}, hint level ${p?.hintLevel ?? 0}`}>
                        {p?.solved ? (
                          <span className="text-accent">✓{p.hintLevel > 0 ? <sup className="text-amber">{p.hintLevel}</sup> : null}</span>
                        ) : p && p.hintLevel > 0 ? (
                          <span className="text-amber">h{p.hintLevel}</span>
                        ) : (
                          <span className="text-line2">·</span>
                        )}
                      </td>
                    )
                  })}
                  <td className="whitespace-nowrap text-right">
                    {t.emergencyFlag && (
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={async () => {
                          const ok = await ask({ title: `Clear emergency flag for ${t.name}?`, body: 'The red emergency indicator will be removed. Incident history remains intact.', confirmLabel: 'Clear flag', danger: false })
                          if (ok) void remove.run(() => api('/api/admin/teams/flag', { method: 'POST', body: { id: t.id } }), `Cleared emergency flag for ${t.name}.`)
                        }}
                      >
                        Clear flag
                      </button>
                    )}{' '}
                    <button
                      className="btn btn-sm"
                      onClick={async () => {
                        const ok = await ask({ title: `Terminate ${t.name}'s session?`, body: 'The current browser will be signed out. The team must contact an organizer for recovery.', confirmLabel: 'Terminate session', danger: true })
                        if (ok) void remove.run(() => api('/api/admin/teams', { method: 'DELETE', body: { id: t.id, action: 'force_logout' } }), `Terminated ${t.name}'s session.`)
                      }}
                    >
                      Force logout
                    </button>{' '}
                    <button
                      className="btn btn-sm btn-danger"
                      disabled={remove.busy}
                      onClick={async () => {
                        const ok = await ask({
                          title: `Permanently delete team "${t.name}"?`,
                          body: `This team has ${t.members.length} registered member(s). This action permanently removes the team, its registered members, active sessions, and all competition records. This cannot be undone.`,
                          confirmLabel: 'Delete team permanently',
                          danger: true,
                        })
                        if (ok) void remove.run(() => api('/api/admin/teams', { method: 'DELETE', body: { id: t.id } }), `Permanently deleted ${t.name}.`)
                      }}
                    >
                      Delete team
                    </button>
                  </td>
                </tr>
              ))}
              {data.teams.length === 0 && (
                <tr>
                  <td colSpan={9 + data.challenges.length} className="py-8 text-center text-dim">
                    No teams yet - add them in the Setup tab.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-dim">
          Matrix: <span className="text-accent">✓</span> solved (small number = hint level used) · <span className="text-amber">h2</span> hint 2 unlocked, not solved yet · · nothing yet. Columns are flag numbers.
        </p>
        <Message message={remove.message} />
      </section>
      {dialog}
    </div>
  )
}
