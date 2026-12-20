import { describe, expect, it } from 'vitest'
import { challenges } from '@/content/challenges'
import { validateChallenges } from '@/lib/validate-content'
import { allVariants, resolveForTeam, resolveVariant, teamIndexOf, variantCount, variantIndexFor } from '@/lib/variants'
import type { Challenge } from '@/lib/types'

/** Which version (1-5) of every challenge the team at `position` gets. */
const setFor = (position: number) => challenges.map((c) => variantIndexFor(position, c) + 1)

describe('who gets which version', () => {
  it('every challenge has 5 versions, so the rotation is built on a prime number', () => {
    for (const c of challenges) expect(variantCount(c), c.id).toBe(5)
  })

  it('a team is given exactly one version of every one of the ten challenges, and it never changes', () => {
    for (const position of [0, 1, 7, 17]) {
      const first = setFor(position)
      expect(first).toHaveLength(10)
      first.forEach((v) => expect(v >= 1 && v <= 5).toBe(true))
      expect(setFor(position)).toEqual(first) // asking again, or refreshing, gives the same
    }
  })

  it('within a block of five teams, nobody shares a version of any challenge', () => {
    for (const start of [0, 5, 10, 15]) {
      for (let q = 0; q < challenges.length; q++) {
        const seen = new Set([0, 1, 2, 3, 4].map((k) => variantIndexFor(start + k, challenges[q])))
        expect(seen.size, `teams ${start}-${start + 4}, question ${q + 1}`).toBe(5)
      }
    }
  })

  it('neighbouring teams never share more than two questions, and 20 teams all have different papers', () => {
    const sets = Array.from({ length: 20 }, (_, t) => setFor(t))
    for (let a = 0; a < sets.length; a++) {
      for (let b = a + 1; b < sets.length; b++) {
        const shared = sets[a].filter((v, i) => v === sets[b][i]).length
        expect(shared, `teams ${a + 1} and ${b + 1}`).toBeLessThanOrEqual(2)
      }
    }
  })

  it('18 teams: every version of every challenge is used by 3 or 4 teams', () => {
    for (let q = 0; q < challenges.length; q++) {
      const counts = [0, 0, 0, 0, 0]
      for (let t = 0; t < 18; t++) counts[variantIndexFor(t, challenges[q])]++
      counts.forEach((n) => expect(n === 3 || n === 4, `question ${q + 1}: ${counts}`).toBe(true))
    }
  })

  it("a team's versions change from question to question (nobody gets 'version 3 of everything')", () => {
    for (let t = 0; t < 18; t++) expect(new Set(setFor(t)).size, `team ${t + 1}`).toBeGreaterThanOrEqual(4)
  })

  it('a team added later never moves anyone else', () => {
    const before = Array.from({ length: 17 }, (_, t) => setFor(t))
    const after = Array.from({ length: 18 }, (_, t) => setFor(t))
    expect(after.slice(0, 17)).toEqual(before)
  })

  it('a challenge with a single version always gives that version', () => {
    const solo = { ...challenges[0], variants: undefined }
    for (let t = 0; t < 8; t++) expect(variantIndexFor(t, solo)).toBe(0)
    expect(variantCount(solo)).toBe(1)
  })

  it('odd inputs fall back to the first version rather than failing', () => {
    expect(variantIndexFor(-3, challenges[0])).toBe(variantIndexFor(0, challenges[0]))
    expect(variantIndexFor(Number.NaN, challenges[0])).toBe(variantIndexFor(0, challenges[0]))
    expect(teamIndexOf(['a', 'b', 'c'], 'c')).toBe(2)
    expect(teamIndexOf(['a', 'b', 'c'], 'zzz')).toBe(0)
  })
})

describe('resolving a version into a flat challenge', () => {
  const base: Challenge = {
    id: 'x', order: 1, title: 'T', domain: 'D', difficulty: 'Easy', points: 100, story: 'base story', data: 'base data', match: 'text',
    answers: ['one'], hints: ['h1', 'h2', 'h3 one'], maxWrongAttempts: 3,
    variants: [
      { data: 'data 2', answers: ['two'], hints: ['a', 'b', 'c two'] },
      { story: 'story 3', data: 'data 3', answers: ['three'], hints: ['a', 'b', 'c three'] },
    ],
  }

  it('version 1 is the challenge itself; later versions replace only story/data/answers/hints', () => {
    const v1 = resolveVariant(base, 0)
    expect([v1.story, v1.data, v1.answers[0], v1.hints[2]]).toEqual(['base story', 'base data', 'one', 'h3 one'])
    const v2 = resolveVariant(base, 1)
    expect([v2.story, v2.data, v2.answers[0], v2.hints[2]]).toEqual(['base story', 'data 2', 'two', 'c two']) // no story of its own: reuses version 1's
    const v3 = resolveVariant(base, 2)
    expect([v3.story, v3.data, v3.answers[0]]).toEqual(['story 3', 'data 3', 'three'])
    for (const v of [v1, v2, v3]) {
      expect([v.id, v.points, v.title, v.maxWrongAttempts]).toEqual(['x', 100, 'T', 3])
      expect('variants' in v).toBe(false) // the flat challenge carries no other version's secrets
    }
  })

  it('allVariants lists every version; out-of-range asks clamp to the last', () => {
    expect(allVariants(base).map((v) => v.answers[0])).toEqual(['one', 'two', 'three'])
    expect(resolveVariant(base, 99).answers[0]).toBe('three')
    expect(allVariants({ ...base, variants: undefined })).toHaveLength(1)
  })

  it('resolveForTeam applies the rotation', () => {
    const answers = [0, 1, 2, 3, 4, 5].map((t) => resolveForTeam(base, t).answers[0])
    expect(new Set(answers.slice(0, 3)).size).toBe(3) // three versions, three consecutive teams: all different
  })
})

describe('the content validator checks every version', () => {
  const good = challenges[0]
  const check = (patch: Partial<Challenge>) => validateChallenges([{ ...good, ...patch } as Challenge])

  it('accepts the shipped content with no errors and no warnings about versions', () => {
    const r = validateChallenges(challenges)
    expect(r.errors).toEqual([])
    expect(r.warnings.filter((w) => /version/.test(w))).toEqual([])
  })

  it('catches a version with missing pieces', () => {
    const v = good.variants![0]
    expect(check({ variants: [{ ...v, hints: ['a', 'b'] as unknown as [string, string, string] }] }).errors.join()).toMatch(/version 2: needs exactly 3/)
    expect(check({ variants: [{ ...v, answers: [] }] }).errors.join()).toMatch(/version 2: `answers`/)
    expect(check({ variants: [{ ...v, data: undefined }] }).errors.join()).toMatch(/needs its own `data`/)
    expect(check({ variants: [{ ...v, story: '  ' }] }).errors.join()).toMatch(/`story` is present but empty/)
  })

  it('warns when two versions have the same answer, or hint 3 does not reveal it', () => {
    const v = good.variants![0]
    expect(check({ variants: [{ ...v, answers: [good.answers[0]], hints: [v.hints[0], v.hints[1], `reveals ${good.answers[0]}`] }] }).warnings.join()).toMatch(/same first answer/)
    expect(check({ variants: [{ ...v, hints: ['a', 'b', 'c'] }] }).warnings.join()).toMatch(/version 2: hint 3/)
  })
})

describe("the organizer's key", () => {
  // imported here so the rest of this file stays about the assignment rule itself
  it('lists every version of every question and one row per team, matching the rule exactly', async () => {
    const { formatAnswerKey, formatAssignment, formatSheets, versionsForTeam } = await import('@/lib/variant-key')
    const key = formatAnswerKey(challenges)
    for (const base of challenges) for (const v of allVariants(base)) expect(key).toContain(v.answers[0])
    expect(key.match(/version \d/g)).toHaveLength(50)

    const names = Array.from({ length: 18 }, (_, i) => `Team ${String.fromCharCode(65 + i)}`)
    const table = formatAssignment(challenges, names)
    names.forEach((n, i) => expect(table).toContain(`${String(i + 1).padStart(3)}  ${n.padEnd(6)}  ${versionsForTeam(i, challenges).map((v) => String(v).padStart(4)).join('')}`))

    const sheets = formatSheets(challenges, names.slice(0, 3))
    // the sheet of team 2 lists exactly the answers that team's own versions accept
    const second = sheets.split('#2  ')[1].split('\n\n')[0]
    challenges.forEach((c, k) => expect(second).toContain(resolveForTeam(c, 1).answers[0]))
    expect(versionsForTeam(1, challenges)).toEqual(challenges.map((c) => variantIndexFor(1, c) + 1))
  })
})
