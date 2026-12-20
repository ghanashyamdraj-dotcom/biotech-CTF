'use client'
import Link from 'next/link'
import { useState } from 'react'
import type { AdminOverview } from '@/lib/api-types'
import { mmss } from '@/lib/format'
import { api } from '../api'
import { Countdown, PhaseChip } from '../Countdown'
import { effectivePhase, useRemainingMs } from '../hooks'
import { Message, useAction } from './useAction'
import { useConfirm } from './useConfirm'

interface Props {
  data: AdminOverview
  receivedAt: number
  refresh: () => void
  onNavigate?: (tab: 'control' | 'teams' | 'feeds' | 'setup') => void
}

export function ControlTab({ data, receivedAt, refresh, onNavigate }: Props) {
  const { timer, event } = data
  const remaining = useRemainingMs(timer, receivedAt)
  const phase = effectivePhase(timer, remaining)
  const clock = useAction(refresh)
  const settings = useAction(refresh)
  const { ask, dialog } = useConfirm()
  const [duration, setDuration] = useState(String(Math.round(event.durationSec / 60)))
  const [freeze, setFreeze] = useState(String(event.freezeMinutes))

  const send = (action: string, extra: object = {}) => api('/api/admin/event', { method: 'POST', body: { action, ...extra } })

  return (
    <div className="grid gap-5 xl:grid-cols-[26rem_1fr]">
      <div className="space-y-5">
        <section className="panel p-5">
          <div className="flex items-center justify-between">
            <h2 className="panel-title">Event clock</h2>
            <PhaseChip phase={phase} />
          </div>
          <div className="my-4">
            <Countdown timer={timer} receivedAt={receivedAt} className="text-7xl" />
          </div>
          <p className="mb-4 font-mono text-sm text-dim">
            {event.durationSec / 60} min event · board freezes for the last {event.freezeMinutes} min
            {timer.frozen && phase !== 'ended' ? <span className="text-amber"> · FROZEN NOW</span> : null}
          </p>

          <div className="flex flex-wrap gap-3">
            {event.status === 'not_started' && (
              <button
                className="btn btn-primary"
                disabled={clock.busy}
                onClick={async () => {
                  const ok = await ask({
                    title: 'Start the event?',
                    body: `The ${event.durationSec / 60}-minute clock starts now and every team sees the challenges immediately.`,
                    confirmLabel: 'Start the clock',
                  })
                  if (ok) void clock.run(() => send('start'), 'Event started.')
                }}
              >
                Start event
              </button>
            )}
            {event.status === 'running' && phase === 'running' && (
              <button className="btn btn-amber" disabled={clock.busy} onClick={() => clock.run(() => send('pause'), 'Paused - the clock is stopped.')}>
                Pause
              </button>
            )}
            {event.status === 'paused' && (
              <button className="btn btn-primary" disabled={clock.busy} onClick={() => clock.run(() => send('resume'), 'Resumed.')}>
                Resume
              </button>
            )}
            {(event.status === 'running' || event.status === 'paused') && (
              <button
                className="btn btn-danger"
                disabled={clock.busy}
                onClick={async () => {
                  const ok = await ask({
                    title: 'End the event?',
                    body: 'Submissions stop for good and the FINAL standings become public on the projector. (If you end it by mistake you can re-open it.)',
                    confirmLabel: 'End & reveal',
                    danger: true,
                  })
                  if (ok) void clock.run(() => send('end'), 'Event ended - final standings are public.')
                }}
              >
                End event &amp; reveal
              </button>
            )}
            {event.status === 'ended' && (
              <button
                className="btn"
                disabled={clock.busy}
                onClick={async () => {
                  const ok = await ask({ title: 'Re-open the event?', body: 'Use this only if you ended it by mistake. The clock continues where it stopped.', confirmLabel: 'Re-open' })
                  if (ok) void clock.run(() => send('reopen'), 'Event re-opened.')
                }}
              >
                Re-open (undo End)
              </button>
            )}
            {event.status !== 'not_started' && (
              <button
                className="btn btn-danger"
                disabled={clock.busy}
                onClick={async () => {
                  const ok = await ask({
                    title: 'Reset event timer?',
                    body: 'This will reset the event timer back to not started so you can start the timer again.',
                    confirmLabel: 'Reset timer',
                    danger: true,
                  })
                  if (ok) void clock.run(() => send('reset-timer'), 'Event timer reset.')
                }}
              >
                Reset timer
              </button>
            )}
          </div>
          <Message message={clock.message} />
        </section>

        <section className="panel p-5">
          <h2 className="panel-title mb-3">Duration &amp; freeze</h2>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              void settings.run(() => send('settings', { durationMin: Number(duration), freezeMin: Number(freeze) }), 'Settings saved.')
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm text-dim">
                Duration (minutes)
                <input className="input mt-1" type="number" min={1} max={240} value={duration} onChange={(e) => setDuration(e.target.value)} />
              </label>
              <label className="block text-sm text-dim">
                Freeze last (minutes)
                <input className="input mt-1" type="number" min={0} max={120} value={freeze} onChange={(e) => setFreeze(e.target.value)} />
              </label>
            </div>
            <div className="flex flex-wrap gap-3">
              <button className="btn" disabled={settings.busy}>
                Save
              </button>
              <button
                type="button"
                className="btn"
                disabled={settings.busy}
                onClick={() => {
                  const next = Math.round(event.durationSec / 60) + 5
                  setDuration(String(next))
                  void settings.run(() => send('settings', { durationMin: next }), `Added 5 minutes (now ${next}).`)
                }}
              >
                +5 min
              </button>
            </div>
          </form>
          <p className="mt-3 text-sm text-dim">Works while the event is running, too. Set the freeze to 0 to never freeze the board.</p>
          <Message message={settings.message} />
        </section>

        <section className="panel p-5">
          <h2 className="panel-title mb-3">Screens &amp; export</h2>
          <div className="flex flex-wrap gap-3">
            <Link href="/leaderboard" target="_blank" className="btn btn-sm">
              Projector leaderboard
            </Link>
            <Link href="/rules" target="_blank" className="btn btn-sm">
              Rules page
            </Link>
            <a href="/api/admin/export" className="btn btn-sm btn-primary">
              Download results CSV
            </a>
          </div>
          <p className="mt-3 text-sm text-dim">The CSV always uses the live, unfrozen standings and includes the lab marks.</p>
        </section>
      </div>

      <section className="panel p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="panel-title">Live standings (never frozen)</h2>
            {onNavigate && (
              <button className="btn btn-sm" onClick={() => onNavigate('teams')}>
                BACK TO FLAGS
              </button>
            )}
          </div>
          <span className={`chip ${timer.frozen && phase !== 'ended' ? 'chip-amber' : 'chip-green'}`}>
            public board: {phase === 'ended' ? 'final' : timer.frozen ? 'frozen' : 'live'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>#</th>
                <th>Team</th>
                <th className="text-right">Score</th>
                <th className="text-center">Flags</th>
                <th className="text-center">Hints</th>
                <th className="text-center">Last solve</th>
                <th className="text-center" title="Lab marks out of 20 if the event ended now">
                  Marks
                </th>
              </tr>
            </thead>
            <tbody>
              {data.teams.map((t) => (
                <tr key={t.id}>
                  <td className="font-mono font-bold text-dim">{t.rank}</td>
                  <td className="font-bold">{t.name}</td>
                  <td className="text-right font-mono text-lg font-bold text-accent">{t.score}</td>
                  <td className="text-center font-mono">{t.solves}</td>
                  <td className="text-center font-mono text-dim">{t.hintsUsed}</td>
                  <td className="text-center font-mono text-dim">{t.lastSolveElapsedSec === null ? '-' : mmss(t.lastSolveElapsedSec)}</td>
                  <td className="text-center font-mono font-bold">{t.mark}</td>
                </tr>
              ))}
              {data.teams.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-dim">
                    No teams yet - add them in the Setup tab.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      {dialog}
    </div>
  )
}
