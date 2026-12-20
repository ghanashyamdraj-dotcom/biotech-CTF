import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { challenges } from '@/content/challenges'
import { validateChallenges } from '@/lib/validate-content'
import { toCard, toDetail } from '@/lib/public-challenge'
import { asText } from '@/lib/text'
import { allVariants } from '@/lib/variants'
import type { Challenge } from '@/lib/types'

const fileExists = (url: string) => fs.existsSync(path.join(process.cwd(), 'public', url))

describe('content/challenges.ts', () => {
  it('passes the content validator with no errors', () => {
    const { errors } = validateChallenges(challenges, { fileExists })
    expect(errors).toEqual([])
  })

  it('has 10 challenges, in order, with unique ids', () => {
    expect(challenges).toHaveLength(10)
    expect(challenges.map((c) => c.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(new Set(challenges.map((c) => c.id)).size).toBe(10)
  })

  it('every challenge has exactly three hints', () => {
    for (const c of challenges) expect(c.hints, c.id).toHaveLength(3)
  })
})

describe('validator catches typical editing mistakes', () => {
  const good = challenges[0]
  const check = (patch: Partial<Challenge>) => validateChallenges([{ ...good, ...patch } as Challenge]).errors.join(' | ')

  it('duplicate ids / orders', () => {
    expect(validateChallenges([good, { ...good, order: 2 }]).errors.join()).toMatch(/duplicate id/)
    expect(validateChallenges([good, { ...good, id: 'other' }]).errors.join()).toMatch(/duplicate order/)
  })
  it('missing or empty pieces', () => {
    expect(check({ hints: ['a', 'b'] as unknown as Challenge['hints'] })).toMatch(/exactly 3/)
    expect(check({ hints: ['a', '', 'c'] })).toMatch(/exactly 3/)
    expect(check({ answers: [] })).toMatch(/answers/)
    expect(check({ story: '  ' })).toMatch(/story/)
    expect(check({ points: 0 })).toMatch(/points/)
    expect(check({ id: 'has space' })).toMatch(/id/)
  })
  it('bad numbers and files', () => {
    expect(check({ match: 'number', answers: ['twenty'] })).toMatch(/not numbers/)
    expect(check({ match: 'rot13' as never })).toMatch(/match/)
    expect(check({ files: ['x.fasta'] })).toMatch(/\/files\//)
    expect(validateChallenges([{ ...good, files: ['/files/nope.txt'] }], { fileExists }).errors.join()).toMatch(/not found/)
  })
  it('warns when hint 3 does not reveal the answer', () => {
    const w = validateChallenges([{ ...good, hints: ['a', 'b', 'c'] }]).warnings.join()
    expect(w).toMatch(/hint 3/)
  })
})

describe('what a browser may see (public challenge payloads)', () => {
  it('cards and details never contain answers, hints or tolerance', () => {
    for (const c of challenges) {
      for (const payload of [toCard(c), toDetail(c)]) {
        expect(Object.keys(payload), c.id).not.toContain('answers')
        expect(Object.keys(payload), c.id).not.toContain('hints')
        expect(Object.keys(payload), c.id).not.toContain('tolerance')
        expect(Object.keys(payload), c.id).not.toContain('stageOneAnswers')
        expect(Object.keys(payload), c.id).not.toContain('stageTwoData')

        const whole = JSON.stringify(payload)
        for (const hint of c.hints) expect(whole, `${c.id}: hint text leaked`).not.toContain(hint)

        // The story/data are meant to be shown (an author may even mention the answer word in the question). Everything ELSE in the payload - titles, format hints, file names - must not contain it.
        const { story: _story, data: _data, ...rest } = payload as unknown as Record<string, unknown>
        void _story
        void _data
        const others = JSON.stringify(rest).toLowerCase()
        for (const answer of c.answers) {
          // short answers like "20" or "Mg" legitimately occur inside other words/numbers
          if (answer.length >= 4) expect(others, `${c.id}: answer "${answer}" leaked`).not.toContain(answer.toLowerCase())
        }
      }
    }
  })

  it('cards hold only display fields', () => {
    expect(Object.keys(toCard(challenges[0])).sort()).toEqual(['difficulty', 'domain', 'id', 'order', 'points', 'title'])
  })

  it('details expose the story and data (post-start content) but nothing secret', () => {
    const d = toDetail(challenges[1])
    expect(d.story).toBe(asText(challenges[1].story))
    expect(d.data).toBe(asText(challenges[1].data!))
    expect(d.maxWrongAttempts).toBe(5) // set per challenge in content/challenges.ts
    expect(Object.keys(d).sort()).toEqual([
      'data', 'difficulty', 'domain', 'files', 'formatHint', 'hasStageTwo', 'id', 'image', 'match', 'maxWrongAttempts', 'order',
      'points', 'referenceContent', 'referenceTitle', 'story', 'title',
    ])
  })

  it("no version's answers or hints are in any payload, and the other versions are not in a team's payload either", () => {
    for (const base of challenges) {
      const [mine, ...others] = allVariants(base)
      const json = JSON.stringify(toDetail(mine)) + JSON.stringify(toCard(mine))
      for (const hint of mine.hints) expect(json, base.id).not.toContain(hint)
      for (const other of others) {
        for (const hint of other.hints) expect(json, base.id).not.toContain(hint)
        if (other.data !== undefined) expect(json, `${base.id}: another version's data`).not.toContain(JSON.stringify(asText(other.data)).slice(1, -1))
      }
      expect(Object.keys(toDetail(base))).not.toContain('variants')
    }
  })

  it('exposes only safe illustrations/reference panels and keeps Stage 2 secret', () => {
    const inheritance = toDetail(challenges.find((c) => c.id === 'inheritance')!)
    expect(inheritance.image).toMatch(/^\/pedigrees\//)
    expect(inheritance.data).toBeNull()
    expect(inheritance.referenceTitle).toBe('Inheritance guide & disease examples')
    expect(inheritance.referenceContent).toContain('01  Cystic fibrosis - Autosomal recessive (AR)')
    expect(inheritance.referenceContent).toContain('10  Prader-Willi syndrome - Genomic imprinting (IMPRINT)')
    const protein = toDetail(challenges.find((c) => c.id === 'protein-message')!)
    expect(protein.referenceTitle).toBe('Standard genetic code')
    expect(protein.referenceContent).toContain('UUU F')
    const primer = toDetail(challenges.find((c) => c.id === 'primer-lab')!)
    expect(primer.hasStageTwo).toBe(true)
    expect(JSON.stringify(primer)).not.toContain('TARGET TEMPLATE')
    expect(JSON.stringify(primer)).not.toContain('Wallace rule')
  })

  it('a new field added to a challenge cannot leak by accident', () => {
    const sneaky = { ...challenges[0], solution: 'SECRET-SOLUTION', internalNotes: 'SECRET-NOTES' } as Challenge
    const json = JSON.stringify(toDetail(sneaky)) + JSON.stringify(toCard(sneaky))
    expect(json).not.toContain('SECRET')
  })
})
