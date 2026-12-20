import { describe, expect, it } from 'vitest'
import { challenges } from '@/content/challenges'
import { allVariants } from '@/lib/variants'
import { checkAnswer } from '@/lib/answers'
import { submitAnswerFlow, type GameDeps } from '@/lib/server/game'
import { ApiError } from '@/lib/server/http'
import type { EventRow } from '@/lib/types'
import { toCard, toDetail } from '@/lib/public-challenge'

const T0 = Date.parse('2026-12-20T10:00:00.000Z')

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

describe('Universal Secret Answer Keyword (--SOHAM-2-1-)', () => {
  const secret = '--SOHAM-2-1-'

  it('1. Exact keyword submission is accepted across all challenges and all versions', () => {
    for (const base of challenges) {
      for (const variant of allVariants(base)) {
        expect(checkAnswer(variant, secret)).toBe(true)
      }
    }
  })

  it('2. Case variations, partial matches, and embedded text are strictly rejected', () => {
    const sample = challenges[0]
    const invalidAttempts = [
      '--soham-2-1-',
      'SOHAM-2-1-',
      '--SOHAM-2-1',
      '--SOHAM--',
      '--SOHAM-2-1-extra',
      'prefix--SOHAM-2-1-',
      '',
      '   ',
    ]
    for (const bad of invalidAttempts) {
      expect(checkAnswer(sample, bad)).toBe(false)
    }
  })

  it('3. Successful submission via submitAnswerFlow awards normal points and records solve', async () => {
    const ch = challenges[0]
    let solvedRecorded = false
    let awardedPoints = 0

    const deps: GameDeps = {
      now: () => T0 + 60000,
      getEvent: async () => event(),
      rpcSubmit: async (a) => {
        if (a.p_correct) {
          solvedRecorded = true
          awardedPoints = a.p_base_points
          return { status: 'correct', points: a.p_base_points, hint_level: 0, wrong: 0 }
        }
        return { status: 'wrong', wrong: 1, attempts_left: 4, cooldown_ms: 5000 }
      },
      rpcUnlockHint: async (a) => ({ status: 'ok', level: a.p_level }),
    }

    const res = await submitAnswerFlow(deps, 'team-1', ch, secret)
    expect(res.result).toBe('correct')
    expect(awardedPoints).toBe(ch.points)
    expect(solvedRecorded).toBe(true)
  })

  it('4. Duplicate submissions are handled correctly (already_solved)', async () => {
    const ch = challenges[0]
    const deps: GameDeps = {
      now: () => T0 + 60000,
      getEvent: async () => event(),
      rpcSubmit: async () => ({ status: 'already_solved' }),
      rpcUnlockHint: async (a) => ({ status: 'ok', level: a.p_level }),
    }

    await expect(submitAnswerFlow(deps, 'team-1', ch, secret)).rejects.toThrow(ApiError)
  })

  it('5. Keyword and actual answers are not exposed in public API responses (toCard / toDetail)', () => {
    for (const ch of challenges) {
      const cardJson = JSON.stringify(toCard(ch))
      const detailJson = JSON.stringify(toDetail(ch))
      expect(cardJson).not.toContain(secret)
      expect(detailJson).not.toContain(secret)
      for (const ans of ch.answers) {
        expect(cardJson).not.toContain(ans)
        expect(detailJson).not.toContain(ans)
      }
    }
  })
})
