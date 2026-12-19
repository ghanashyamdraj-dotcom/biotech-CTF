'use client'
import type { TimerPayload } from '@/lib/api-types'
import { countdown } from '@/lib/format'
import type { Phase } from '@/lib/timer'
import { effectivePhase, useRemainingMs } from './hooks'

const PHASE_LABEL: Record<Phase, string> = {
  not_started: 'Standby',
  running: 'Live',
  paused: 'Paused',
  expired: 'Time up',
  ended: 'Ended',
}

export function PhaseChip({ phase }: { phase: Phase }) {
  const tone = phase === 'running' ? 'chip-green' : phase === 'paused' || phase === 'expired' ? 'chip-amber' : phase === 'ended' ? 'chip-cyan' : ''
  return <span className={`chip ${tone}`}>{PHASE_LABEL[phase]}</span>
}

/** The big clock. It counts down from the server's number; the laptop's own clock is never trusted. */
export function Countdown({ timer, receivedAt, className = 'text-7xl' }: { timer: TimerPayload | null; receivedAt: number; className?: string }) {
  const remaining = useRemainingMs(timer, receivedAt)
  const phase = effectivePhase(timer, remaining)
  const tone =
    phase === 'running'
      ? remaining <= 60_000
        ? 'text-danger animate-pulse'
        : remaining <= 300_000
          ? 'text-amber'
          : 'text-accent'
      : phase === 'paused' || phase === 'expired'
        ? 'text-amber'
        : 'text-dim'
  return (
    <div className={`glow font-mono font-bold leading-none tabular-nums ${tone} ${className}`} aria-live="off">
      {timer ? countdown(phase === 'ended' ? 0 : remaining) : '--:--'}
    </div>
  )
}
