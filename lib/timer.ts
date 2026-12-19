import type { EventRow } from './types'

/**
 * The server is the only clock that matters. The browser merely displays what this returns.
 *
 *   not_started  - organizer has not pressed Start
 *   running      - clock is ticking and time remains
 *   paused       - organizer paused; clock is stopped
 *   expired      - status is still "running" but the time is up (organizer has not pressed End yet)
 *   ended        - organizer pressed End; final results are public
 */
export type Phase = 'not_started' | 'running' | 'paused' | 'expired' | 'ended'

export type TimerSource = Pick<
  EventRow,
  'status' | 'started_at' | 'duration_sec' | 'paused_at' | 'total_paused_sec' | 'freeze_minutes'
>

export interface TimerInfo {
  phase: Phase
  durationMs: number
  elapsedMs: number
  remainingMs: number
  /** Event-seconds from which the public leaderboard is frozen (null = never freeze). */
  freezeFromSec: number | null
  /** True while the public leaderboard must show the frozen snapshot. */
  frozen: boolean
}

export function computeTimer(ev: TimerSource, nowMs: number): TimerInfo {
  const durationMs = ev.duration_sec * 1000
  const freezeSec = ev.freeze_minutes * 60
  const freezeFromSec = freezeSec > 0 ? Math.max(0, ev.duration_sec - freezeSec) : null
  const startedMs = ev.started_at ? Date.parse(ev.started_at) : NaN

  if (ev.status === 'not_started' || !Number.isFinite(startedMs)) {
    return { phase: 'not_started', durationMs, elapsedMs: 0, remainingMs: durationMs, freezeFromSec, frozen: false }
  }

  // While paused (or ended) the clock is stopped at paused_at.
  const stoppedAt = ev.paused_at ? Date.parse(ev.paused_at) : nowMs
  const clockMs = ev.status === 'running' ? nowMs : stoppedAt
  const elapsedMs = Math.max(0, clockMs - startedMs - ev.total_paused_sec * 1000)
  const remainingMs = Math.max(0, durationMs - elapsedMs)

  const phase: Phase = ev.status === 'running' ? (remainingMs > 0 ? 'running' : 'expired') : ev.status
  const frozen = phase !== 'ended' && freezeFromSec !== null && elapsedMs >= freezeFromSec * 1000

  return { phase, durationMs, elapsedMs, remainingMs, freezeFromSec, frozen }
}

/** Teams may submit answers and unlock hints only while the clock is really running. */
export function canAct(t: TimerInfo): boolean {
  return t.phase === 'running'
}

/** Challenge text is visible while running, after time is up, and after the end - never before start or while paused. */
export function canViewContent(t: TimerInfo): boolean {
  return t.phase === 'running' || t.phase === 'expired' || t.phase === 'ended'
}

export function elapsedSec(t: TimerInfo): number {
  return Math.floor(t.elapsedMs / 1000)
}
