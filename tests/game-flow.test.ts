import { describe, expect, it } from 'vitest'
import { challenges } from '@/content/challenges'
import { submitAnswerFlow, submitStageOneFlow, unlockHintFlow, type GameDeps } from '@/lib/server/game'
import { ApiError } from '@/lib/server/http'
import type { HintArgs, HintRpcResult, SubmitArgs, SubmitRpcResult } from '@/lib/server/store'
import type { Challenge, EventRow } from '@/lib/types'

const T0 = Date.parse('2026-12-20T10:00:00.000Z')
const MIN = 60_000
const transcription = challenges.find((c) => c.id === 'dna-transcription')!
const primerChallenge = challenges.find((c) => c.id === 'primer-lab')!

function event(over: Partial<EventRow> = {}): EventRow {
  return {
    id: 1,
    status: 'running',
    started_at: new Date(T0).toISOString(),
    duration_sec: 1800,
    paused_at: null,
    total_paused_sec: 0,
    freeze_minutes: 5,
    ended_at: null,
    ...over,
  }
}

function fakeDeps(ev: EventRow, nowMin: number, answers: { submit?: SubmitRpcResult; hint?: HintRpcResult } = {}) {
  const submitCalls: SubmitArgs[] = []
  const hintCalls: HintArgs[] = []
  const deps: GameDeps = {
    now: () => T0 + nowMin * MIN,
    getEvent: async () => ev,
    rpcSubmit: async (a) => {
      submitCalls.push(a)
      return answers.submit ?? { status: 'wrong', wrong: 1, attempts_left: 9, cooldown_ms: 5000 }
    },
    rpcUnlockHint: async (a) => {
      hintCalls.push(a)
      return answers.hint ?? { status: 'ok', level: a.p_level }
    },
  }
  return { deps, submitCalls, hintCalls }
}

async function failure(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError)
    return e as ApiError
  }
  throw new Error('expected the call to fail')
}

const NOT_RUNNING: [string, EventRow, number][] = [
  ['not started', event({ status: 'not_started', started_at: null }), 0],
  ['paused', event({ status: 'paused', paused_at: new Date(T0 + 5 * MIN).toISOString() }), 9],
  ['time up (organizer has not pressed End)', event(), 31],
  ['ended', event({ status: 'ended', paused_at: new Date(T0 + 20 * MIN).toISOString(), ended_at: new Date(T0 + 20 * MIN).toISOString() }), 25],
]

describe('submissions are rejected unless the event is running and inside its time', () => {
  it.each(NOT_RUNNING)('%s', async (_name, ev, nowMin) => {
    const { deps, submitCalls } = fakeDeps(ev, nowMin)
    const err = await failure(submitAnswerFlow(deps, 'team-1', transcription, 'AUGCCGAUUGCAGU'))
    expect(err.status).toBe(409)
    expect(err.code).toBe('not_running')
    expect(submitCalls).toHaveLength(0) // never even reached the database
  })

  it('accepts a submission while running', async () => {
    const { deps, submitCalls } = fakeDeps(event(), 12.5, { submit: { status: 'correct', points: 100, hint_level: 0, wrong: 0 } })
    expect(await submitAnswerFlow(deps, 'team-1', transcription, ' AUGCCGAUUGCAGU ')).toEqual({ result: 'correct', points: 100, hintLevel: 0 })
    expect(submitCalls).toHaveLength(1)
  })

  it('stops accepting at the exact end of the clock, accounting for paused time', async () => {
    const pausedFor10 = event({ total_paused_sec: 600 })
    expect((await failure(submitAnswerFlow(fakeDeps(pausedFor10, 40.01).deps, 't', transcription, 'x'))).code).toBe('not_running')
    const { deps, submitCalls } = fakeDeps(pausedFor10, 39.9)
    await submitAnswerFlow(deps, 't', transcription, 'x')
    expect(submitCalls).toHaveLength(1)
  })
})

describe('submitAnswerFlow', () => {
  it('validates the answer before touching the database', async () => {
    for (const bad of [undefined, null, 42, {}, ['a'], '', '   ', 'x'.repeat(301)]) {
      const { deps, submitCalls } = fakeDeps(event(), 5)
      const err = await failure(submitAnswerFlow(deps, 't', transcription, bad))
      expect(err.status, JSON.stringify(bad)).toBe(400)
      expect(submitCalls).toHaveLength(0)
    }
  })

  it('tells the database what the server decided, and nothing the client could forge', async () => {
    const { deps, submitCalls } = fakeDeps(event(), 5)
    await submitAnswerFlow(deps, 'team-1', transcription, 'wrong answer')
    await submitAnswerFlow(deps, 'team-1', transcription, "5'-augccgauugcagu-3'")
    expect(submitCalls[0]).toMatchObject({
      p_team: 'team-1',
      p_challenge: 'dna-transcription',
      p_raw: 'wrong answer',
      p_correct: false,
      p_base_points: 100,
      p_percents: [100, 85, 50, 10],
      p_elapsed_sec: 300, // 5 minutes into the event
      p_cooldown_sec: 5,
      p_max_wrong: 3, // this challenge sets its own strict limit
    })
    expect(submitCalls[1]).toMatchObject({ p_correct: true })
  })

  it('a challenge can override the attempt limit', async () => {
    const strict: Challenge = { ...transcription, maxWrongAttempts: 2 }
    const { deps, submitCalls } = fakeDeps(event(), 5)
    await submitAnswerFlow(deps, 't', strict, 'x')
    expect(submitCalls[0].p_max_wrong).toBe(2)
  })

  it('maps every database outcome to the right response', async () => {
    const run = (submit: SubmitRpcResult) => submitAnswerFlow(fakeDeps(event(), 5, { submit }).deps, 't', transcription, 'x')

    expect(await run({ status: 'wrong', wrong: 2, attempts_left: 8, cooldown_ms: 5000 })).toEqual({ result: 'wrong', attemptsLeft: 8, cooldownMs: 5000 })

    const cooldown = await failure(run({ status: 'cooldown', retry_in_ms: 3200, wrong: 1, attempts_left: 9 }))
    expect([cooldown.status, cooldown.code, cooldown.extra.retryAfterMs, cooldown.extra.attemptsLeft]).toEqual([429, 'cooldown', 3200, 9])

    const locked = await failure(run({ status: 'locked', wrong: 10, attempts_left: 0 }))
    expect([locked.status, locked.code]).toEqual([403, 'locked'])

    const solved = await failure(run({ status: 'already_solved' }))
    expect([solved.status, solved.code]).toEqual([409, 'already_solved'])
  })
})

describe('the primer challenge keeps Stage 2 behind Stage 1', () => {
  it('releases the Stage 2 prompt only for the assigned correct Stage 1 answer', async () => {
    const { deps } = fakeDeps(event(), 5)
    const correct = await submitStageOneFlow(deps, primerChallenge, 'S1_S3_S6')
    expect(correct).toEqual({ result: 'correct', stageTwoData: primerChallenge.stageTwoData })

    const wrong = await submitStageOneFlow(deps, primerChallenge, 'S1_S2_S3')
    expect(wrong).toEqual({ result: 'wrong' })
  })

  it('does not allow a final flag submission to bypass Stage 1', async () => {
    const { deps, submitCalls } = fakeDeps(event(), 5)
    const err = await failure(submitAnswerFlow(deps, 'team-1', primerChallenge, primerChallenge.answers[0], 'wrong-stage-one'))
    expect([err.status, err.code]).toEqual([409, 'stage_locked'])
    expect(submitCalls).toHaveLength(0)
  })
})

describe('unlockHintFlow', () => {
  it('only hands out hint text after the database confirmed the unlock', async () => {
    const { deps } = fakeDeps(event(), 5, { hint: { status: 'ok', level: 1 } })
    expect(await unlockHintFlow(deps, 't', transcription, 1)).toEqual({ level: 1, hint: transcription.hints[0] })
  })

  it('is idempotent for a double click', async () => {
    const { deps } = fakeDeps(event(), 5, { hint: { status: 'already_unlocked', level: 2 } })
    expect(await unlockHintFlow(deps, 't', transcription, 1)).toEqual({ level: 2, hint: transcription.hints[0] }) // asked for 1, already had 2
  })

  it('never leaks hint text when the database refuses', async () => {
    for (const hint of [{ status: 'bad_level', level: 0 }, { status: 'already_solved' }] as HintRpcResult[]) {
      const err = await failure(unlockHintFlow(fakeDeps(event(), 5, { hint }).deps, 't', transcription, 2))
      expect(err.status).toBe(409)
      for (const h of transcription.hints) expect(JSON.stringify([err.message, err.extra])).not.toContain(h)
    }
    const bad = await failure(unlockHintFlow(fakeDeps(event(), 5, { hint: { status: 'bad_level', level: 1 } }).deps, 't', transcription, 3))
    expect(bad.message).toContain('Hint 2') // tells the team which one is next
  })

  it('validates the level and the event state first', async () => {
    for (const level of [0, 4, -1, 1.5, '1', null, undefined]) {
      const { deps, hintCalls } = fakeDeps(event(), 5)
      expect((await failure(unlockHintFlow(deps, 't', transcription, level))).status, String(level)).toBe(400)
      expect(hintCalls).toHaveLength(0)
    }
    for (const [name, ev, nowMin] of NOT_RUNNING) {
      const { deps, hintCalls } = fakeDeps(ev, nowMin)
      expect((await failure(unlockHintFlow(deps, 't', transcription, 1))).code, name).toBe('not_running')
      expect(hintCalls).toHaveLength(0)
    }
  })

  it('asks the database for exactly the requested level', async () => {
    const { deps, hintCalls } = fakeDeps(event(), 5)
    await unlockHintFlow(deps, 'team-9', transcription, 3)
    expect(hintCalls[0]).toEqual({ p_team: 'team-9', p_challenge: 'dna-transcription', p_level: 3, p_max_level: 3 })
  })
})
