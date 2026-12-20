'use client'
import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { AdminOverview } from '@/lib/api-types'
import { api } from '../api'
import { Countdown, PhaseChip } from '../Countdown'
import { effectivePhase, usePoll, useRemainingMs } from '../hooks'
import { ControlTab } from './ControlTab'
import { FeedsTab } from './FeedsTab'
import { SetupTab } from './SetupTab'
import { TeamsTab } from './TeamsTab'

type Tab = 'control' | 'teams' | 'feeds' | 'setup'
const TABS: { id: Tab; label: string }[] = [
  { id: 'control', label: 'Control' },
  { id: 'teams', label: 'Teams' },
  { id: 'feeds', label: 'Feeds' },
  { id: 'setup', label: 'Setup' },
]

function AdminLogin({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api('/api/admin/login', { method: 'POST', body: { password } })
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <div className="panel p-7">
        <h1 className="glow mb-1 font-mono text-2xl font-black uppercase text-accent">Organizer console</h1>
        <p className="mb-5 text-sm text-dim">Breach at Lab 7 · admin only</p>
        <form onSubmit={submit} className="space-y-4">
          <label className="panel-title block" htmlFor="pw">
            Password
          </label>
          <input id="pw" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="current-password" />
          <button className="btn btn-primary w-full" disabled={busy || !password}>
            {busy ? 'Checking...' : 'Enter'}
          </button>
          <p role="alert" className="min-h-[1.5rem] font-mono text-sm text-danger">
            {error}
          </p>
        </form>
        <Link href="/" className="text-sm text-dim underline">
          Back to the team login
        </Link>
      </div>
    </main>
  )
}

export function AdminApp() {
  const { data, error, receivedAt, refresh } = usePoll<AdminOverview>('/api/admin/overview', 2500)
  const [tab, setTab] = useState<Tab>('control')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [inspectingIncident, setInspectingIncident] = useState<AdminOverview['incidents'][0] | null>(null)
  const seenIncidentIds = useRef<Set<string>>(new Set())
  const audioCtxRef = useRef<AudioContext | null>(null)

  const remaining = useRemainingMs(data?.timer, receivedAt)
  const phase = effectivePhase(data?.timer, remaining)

  // Play alert beep on new unresolved incident
  useEffect(() => {
    if (!data?.incidents) return
    const unresolved = data.incidents.filter((inc) => !inc.recoveredAt)
    const hasNew = unresolved.some((inc) => !seenIncidentIds.current.has(inc.id))
    if (hasNew) {
      for (const inc of unresolved) seenIncidentIds.current.add(inc.id)
      if (soundEnabled) {
        try {
          if (!audioCtxRef.current) {
            const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
            audioCtxRef.current = new AudioContextClass()
          }
          const ctx = audioCtxRef.current
          if (ctx.state === 'suspended') void ctx.resume()
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'sawtooth'
          osc.frequency.setValueAtTime(880, ctx.currentTime)
          osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.2)
          gain.gain.setValueAtTime(0.3, ctx.currentTime)
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3)
          osc.connect(gain)
          gain.connect(ctx.destination)
          osc.start()
          osc.stop(ctx.currentTime + 0.3)
        } catch {
          // Audio context not allowed or supported
        }
      }
    }
  }, [data?.incidents, soundEnabled])

  if (error?.status === 401) return <AdminLogin onDone={refresh} />

  async function logout() {
    await api('/api/admin/logout', { method: 'POST', body: {} }).catch(() => {})
    window.location.reload()
  }

  const activeIncidents = data?.incidents.filter((inc) => !inc.recoveredAt) ?? []
  const latestEmergency = activeIncidents[0]

  return (
    <div className="min-h-screen bg-bg text-text">
      {/* Global Emergency Banner — persistent across all tabs */}
      {latestEmergency && (
        <aside className="border-b border-amber/40 bg-amber/15 px-6 py-3 text-amber shadow-md" aria-label="Emergency alert">
          <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="animate-pulse font-mono text-lg font-black text-danger">🚨 EMERGENCY</span>
              <div>
                <p className="font-mono text-xs font-bold tracking-[0.18em]">
                  TEAM: <span className="text-accent">{latestEmergency.team}</span> · EVENT: <span className="text-danger">{latestEmergency.category.toUpperCase()}</span>
                </p>
                <p className="font-mono text-[11px] text-dim">
                  Time: {new Date(latestEmergency.occurredAt).toLocaleTimeString()} · Route: {latestEmergency.route} · Signals: {latestEmergency.signals.join(', ')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                className="btn btn-sm btn-primary"
                onClick={() => setInspectingIncident(latestEmergency)}
              >
                Inspect Incident &amp; Team Details
              </button>
              <button
                className="btn btn-sm"
                onClick={() => setSoundEnabled(!soundEnabled)}
                title="Toggle alert sound"
              >
                🔊 {soundEnabled ? 'Sound ON' : 'Sound OFF'}
              </button>
            </div>
          </div>
        </aside>
      )}

      <header className="border-b border-line bg-bg/75 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-5 gap-y-2 px-6 py-3">
          <div className="flex items-center gap-3">
            <h1 className="glow font-mono text-lg font-bold uppercase tracking-[0.2em] text-accent">Organizer console</h1>
            {activeIncidents.length > 0 && (
              <span className="rounded bg-danger/20 px-2 py-0.5 font-mono text-xs font-bold text-danger">
                {activeIncidents.length} active emergency incident{activeIncidents.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
          {data && <PhaseChip phase={phase} />}
          {data && <Countdown timer={data.timer} receivedAt={receivedAt} className="text-3xl" />}
          <nav className="ml-auto flex items-center gap-2" aria-label="Sections">
            {TABS.map((t) => (
              <button key={t.id} className={`btn btn-sm ${tab === t.id ? 'btn-primary' : ''}`} onClick={() => setTab(t.id)} aria-pressed={tab === t.id}>
                {t.label}
              </button>
            ))}
            <button className="btn btn-sm" onClick={() => setSoundEnabled(!soundEnabled)}>
              🔊 {soundEnabled ? 'Sound ON' : 'Sound OFF'}
            </button>
            <button className="btn btn-sm" onClick={logout}>
              Log out
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-6 py-5">
        {error && (
          <p role="status" className="mb-4 rounded border border-amber/60 bg-amber/10 px-4 py-2 font-mono text-sm text-amber">
            Connection problem - retrying. {error.message}
          </p>
        )}
        {!data ? (
          <p className="cursor py-24 text-center font-mono text-2xl text-dim">Connecting</p>
        ) : tab === 'control' ? (
          <ControlTab data={data} receivedAt={receivedAt} refresh={refresh} onNavigate={setTab} />
        ) : tab === 'teams' ? (
          <TeamsTab data={data} refresh={refresh} />
        ) : tab === 'feeds' ? (
          <FeedsTab data={data} />
        ) : (
          <SetupTab data={data} refresh={refresh} />
        )}
      </main>

      {/* Incident & Team Details Modal */}
      {inspectingIncident && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-bg/90 p-6 backdrop-blur" role="dialog" aria-modal="true">
          <div className="panel w-full max-w-2xl space-y-4 p-6">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="font-mono text-lg font-bold text-accent">Incident &amp; Team Inspector</h2>
              <button className="btn btn-sm" onClick={() => setInspectingIncident(null)}>Close [X]</button>
            </div>
            <div className="space-y-3 font-mono text-xs">
              <div className="grid grid-cols-2 gap-3 bg-bg2 p-3">
                <div><span className="text-dim">Team:</span> <strong className="text-text">{inspectingIncident.team}</strong></div>
                <div><span className="text-dim">Category:</span> <strong className="text-danger">{inspectingIncident.category}</strong></div>
                <div><span className="text-dim">Occurred At:</span> <strong className="text-text">{new Date(inspectingIncident.occurredAt).toLocaleString()}</strong></div>
                <div><span className="text-dim">Status:</span> <strong className={inspectingIncident.recoveredAt ? 'text-accent' : 'text-amber'}>{inspectingIncident.recoveredAt ? `Recovered at ${new Date(inspectingIncident.recoveredAt).toLocaleTimeString()}` : 'Unresolved'}</strong></div>
                <div><span className="text-dim">Route:</span> <strong className="text-cyan">{inspectingIncident.route}</strong></div>
                <div><span className="text-dim">Signals:</span> <strong className="text-text">{inspectingIncident.signals.join(', ')}</strong></div>
              </div>
              <div>
                <h3 className="mb-2 font-bold text-accent">Registered Team Members &amp; USNs:</h3>
                {inspectingIncident.members && inspectingIncident.members.length > 0 ? (
                  <ul className="space-y-1 rounded bg-bg2 p-3">
                    {inspectingIncident.members.map((m) => (
                      <li key={m.usn} className="flex items-center justify-between">
                        <span>{m.isLeader ? '★ ' : ''}{m.fullName}</span>
                        <span className="font-mono text-cyan">{m.usn}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-dim">No member details found.</p>
                )}
              </div>
              {data && (
                <div>
                  <h3 className="mb-2 font-bold text-accent">All Incidents for Team {inspectingIncident.team}:</h3>
                  <div className="max-h-48 overflow-y-auto space-y-2">
                    {data.incidents.filter((inc) => inc.teamId === inspectingIncident.teamId).map((inc) => (
                      <div key={inc.id} className="rounded bg-bg2 p-2 flex items-center justify-between">
                        <div>
                          <span className="text-danger font-bold">{inc.category}</span> · <span className="text-dim">{new Date(inc.occurredAt).toLocaleTimeString()}</span>
                        </div>
                        <span className={inc.recoveredAt ? 'text-accent' : 'text-amber'}>{inc.recoveredAt ? 'Recovered' : 'Unresolved'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end pt-3">
              <button className="btn btn-primary" onClick={() => setInspectingIncident(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
