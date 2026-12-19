import { describe, expect, it } from 'vitest'
import { canAct, canViewContent, computeTimer, elapsedSec, type TimerSource } from '@/lib/timer'
import { countdown, mmss } from '@/lib/format'

const T0 = Date.parse('2026-12-20T10:00:00.000Z')
const MIN = 60_000
const at = (minutes: number) => T0 + minutes * MIN

function event(over: Partial<TimerSource> = {}): TimerSource {
  return {
    status: 'running',
    started_at: new Date(T0).toISOString(),
    duration_sec: 1800,
    paused_at: null,
    total_paused_sec: 0,
    freeze_minutes: 5,
    ...over,
  }
}

describe('computeTimer', () => {
  it('not started: full duration, nothing to act on', () => {
    const t = computeTimer(event({ status: 'not_started', started_at: null }), at(5))
    expect(t.phase).toBe('not_started')
    expect(t.remainingMs).toBe(30 * MIN)
    expect(canAct(t)).toBe(false)
    expect(canViewContent(t)).toBe(false)
  })

  it('running: remaining counts down from started_at', () => {
    expect(computeTimer(event(), at(0)).remainingMs).toBe(30 * MIN)
    expect(computeTimer(event(), at(10)).remainingMs).toBe(20 * MIN)
    expect(computeTimer(event(), at(10) + 500).remainingMs).toBe(20 * MIN - 500)
    const t = computeTimer(event(), at(12.5))
    expect(t.phase).toBe('running')
    expect(elapsedSec(t)).toBe(750)
    expect(canAct(t)).toBe(true)
    expect(canViewContent(t)).toBe(true)
  })

  it('pause stops the clock; resume continues from where it stopped', () => {
    // started 10:00, paused at 10:10 (20 min left)
    const paused = event({ status: 'paused', paused_at: new Date(at(10)).toISOString() })
    expect(computeTimer(paused, at(10)).remainingMs).toBe(20 * MIN)
    expect(computeTimer(paused, at(25)).remainingMs).toBe(20 * MIN) // still frozen 15 minutes later
    expect(computeTimer(paused, at(25)).phase).toBe('paused')
    expect(canAct(computeTimer(paused, at(25)))).toBe(false)
    expect(canViewContent(computeTimer(paused, at(25)))).toBe(false)

    // resumed at 10:25 (15 min paused). At 10:35 only 20 min of play have elapsed -> 10 min left.
    const resumed = event({ status: 'running', paused_at: null, total_paused_sec: 15 * 60 })
    expect(computeTimer(resumed, at(25)).remainingMs).toBe(20 * MIN)
    expect(computeTimer(resumed, at(35)).remainingMs).toBe(10 * MIN)
    expect(canAct(computeTimer(resumed, at(35)))).toBe(true)
  })

  it('several pause/resume cycles add up', () => {
    const ev = event({ total_paused_sec: 5 * 60 + 90 }) // 5 min + 1.5 min paused in total
    expect(computeTimer(ev, at(20)).remainingMs).toBe(30 * MIN - (20 * MIN - 6.5 * MIN))
  })

  it('time up while still "running" is its own phase and blocks submissions', () => {
    const t = computeTimer(event(), at(30))
    expect(t.phase).toBe('expired')
    expect(t.remainingMs).toBe(0)
    expect(canAct(t)).toBe(false)
    expect(canViewContent(t)).toBe(true) // read-only
    expect(computeTimer(event(), at(31)).remainingMs).toBe(0) // never negative
  })

  it('ended is read-only and the clock stays stopped', () => {
    const ended = event({ status: 'ended', paused_at: new Date(at(22)).toISOString() })
    const t = computeTimer(ended, at(40))
    expect(t.phase).toBe('ended')
    expect(t.remainingMs).toBe(8 * MIN)
    expect(canAct(t)).toBe(false)
    expect(canViewContent(t)).toBe(true)
  })

  it('freeze window: the last freeze_minutes of play', () => {
    expect(computeTimer(event(), at(24.9)).frozen).toBe(false)
    expect(computeTimer(event(), at(25)).frozen).toBe(true)
    expect(computeTimer(event(), at(25)).freezeFromSec).toBe(25 * 60)
    expect(computeTimer(event(), at(31)).frozen).toBe(true) // time up but not revealed yet
    expect(computeTimer(event({ status: 'ended', paused_at: new Date(at(31)).toISOString() }), at(40)).frozen).toBe(false) // final reveal
    expect(computeTimer(event({ status: 'not_started', started_at: null }), at(0)).frozen).toBe(false)
  })

  it('freeze follows paused time, and can be switched off', () => {
    const paused = event({ total_paused_sec: 10 * 60 })
    expect(computeTimer(paused, at(34)).frozen).toBe(false) // 24 min of play
    expect(computeTimer(paused, at(35)).frozen).toBe(true)
    expect(computeTimer(event({ freeze_minutes: 0 }), at(29.9)).frozen).toBe(false)
    expect(computeTimer(event({ freeze_minutes: 0 }), at(29.9)).freezeFromSec).toBeNull()
  })

  it('a longer duration pushes everything out', () => {
    const t = computeTimer(event({ duration_sec: 2400 }), at(30))
    expect(t.phase).toBe('running')
    expect(t.remainingMs).toBe(10 * MIN)
  })

  it('treats a running event with a broken start time as not started', () => {
    expect(computeTimer(event({ started_at: 'garbage' }), at(5)).phase).toBe('not_started')
  })
})

describe('format', () => {
  it('formats clocks', () => {
    expect(mmss(0)).toBe('00:00')
    expect(mmss(125)).toBe('02:05')
    expect(mmss(3725)).toBe('1:02:05')
    expect(countdown(1)).toBe('00:01') // rounds up: never 00:00 while time remains
    expect(countdown(0)).toBe('00:00')
    expect(countdown(1_800_000)).toBe('30:00')
  })
})
