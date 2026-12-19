/**
 * Re-computes every starter answer FROM THE CHALLENGE DATA in content/challenges.ts and checks it against
 * `answers[0]`. If you edit a story/data block (new DNA sequence, new ladder distances, ...) these tests
 * recompute the answer from your new text, so they tell you immediately whether your `answers` still match.
 *
 * They find challenges by `id`. If you rename an id, or replace a puzzle with a different kind of puzzle,
 * update (or delete) the matching test below. New challenges with new ids are still checked structurally
 * by tests/content-structure.test.ts.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { challenges } from '@/content/challenges'
import { checkAnswer, parseNumber, withinTolerance } from '@/lib/answers'
import {
  cfuPerMl,
  decodeTwoBitDna,
  digestLinear,
  findPrematureStopIds,
  firstOrf,
  fitLogLinear,
  reverseComplement,
} from '@/lib/bio'
import { asText } from '@/lib/text'
import type { Challenge } from '@/lib/types'

function get(id: string): Challenge {
  const c = challenges.find((x) => x.id === id)
  if (!c) throw new Error(`Challenge "${id}" was not found in content/challenges.ts. If you renamed it, update this test.`)
  return c
}
const story = (c: Challenge) => asText(c.story)
const data = (c: Challenge) => asText(c.data ?? '').trim()

/** The computed solution must be accepted by the real checker AND be the listed answer. */
function expectSolution(c: Challenge, computed: string) {
  expect(checkAnswer(c, computed), `computed "${computed}" is not accepted by the checker`).toBe(true)
  expect(
    checkAnswer({ match: c.match, answers: [c.answers[0]], tolerance: c.tolerance }, computed),
    `computed "${computed}" does not match answers[0] = "${c.answers[0]}"`,
  ).toBe(true)
}

describe('answers re-computed from the challenge data', () => {
  it('1. The DNA Decoder - reverse complement', () => {
    const c = get('revcomp')
    const strand = /5'-([ACGT]+)-3'/i.exec(story(c))?.[1]
    expect(strand, 'no 5\'-...-3\' strand found in the story').toBeTruthy()
    const computed = reverseComplement(strand!)
    expect(computed).toBe('TCAGGTACGCAT')
    expectSolution(c, computed)
  })

  it('2. The Hidden Gene - first ORF translated', () => {
    const c = get('orf')
    const orf = firstOrf(data(c))
    expect(orf).not.toBeNull()
    expect(orf!.terminated, 'the ORF has no in-frame stop').toBe(true)
    expect(orf!.protein).toBe('MAGICDNA')
    expectSolution(c, orf!.protein)
  })

  it('3. The EcoRI Trap - largest fragment', () => {
    const c = get('ecori')
    const fragments = digestLinear(data(c), 'GAATTC', 1) // G^AATTC
    expect(fragments).toEqual([6, 20, 8])
    expect(fragments.reduce((a, b) => a + b, 0)).toBe(data(c).length)
    expectSolution(c, String(Math.max(...fragments)))
  })

  it('4. The PCR Crime Scene - the one swapped reagent that restores the band', () => {
    const c = get('pcr')
    const rescues = [...story(c).matchAll(/R\d+:\s*fresh\s+(.+?)\s*→\s*(.+)/gi)].map((m) => ({ reagent: m[1].trim(), result: m[2].trim() }))
    expect(rescues).toHaveLength(4)
    const restored = rescues.filter((r) => !/no band/i.test(r.result) && /band/i.test(r.result))
    expect(restored, 'exactly one rescue reaction should restore the band').toHaveLength(1)
    expect(restored[0].reagent).toMatch(/MgCl/)
    for (const alias of ['MgCl2', 'magnesium chloride', 'magnesium', 'Mg2+', 'Mg']) {
      expect(checkAnswer(c, alias), alias).toBe(true)
    }
    expectSolution(c, restored[0].reagent) // "MgCl₂" as typed in the story
  })

  it('5. The Ladder Clue - log-linear interpolation', () => {
    const c = get('ladder')
    const ladder = [...story(c).matchAll(/(\d+)\s*bp at (\d+)\s*mm/g)].map((m) => ({ size: Number(m[1]), dist: Number(m[2]) }))
    const mystery = Number(/(?:mystery band|unknown band|sample)[^.]*?(\d+)\s*mm/i.exec(story(c))?.[1])
    expect(ladder.length).toBeGreaterThanOrEqual(3)
    expect(Number.isFinite(mystery), 'could not find the mystery band distance').toBe(true)
    const size = fitLogLinear(ladder)(mystery)
    expect(size).toBeCloseTo(125, 6)
    expectSolution(c, String(Math.round(size)))
    // and the tolerance really is +/- 5 bp
    expect(checkAnswer(c, '120')).toBe(true)
    expect(checkAnswer(c, '130')).toBe(true)
    expect(checkAnswer(c, '131')).toBe(false)
  })

  it('6. The Colony Count - CFU/mL from the countable plate', () => {
    const c = get('colonies')
    const text = story(c)
    const volume = Number(/(\d*\.?\d+)\s*mL of each dilution/i.exec(text)?.[1])
    expect(volume).toBeCloseTo(0.1)
    const plates = [...text.matchAll(/10([⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)\s*→\s*(.+?)(?:;|\.\s|$)/g)].map((m) => ({
      dilutionExp: Number(m[1].normalize('NFKC').replace(/\D/g, '')),
      colonies: Number(/(\d+)\s*colonies/i.exec(m[2])?.[1] ?? NaN) || null,
    }))
    expect(plates).toEqual([
      { dilutionExp: 5, colonies: null }, // TNTC
      { dilutionExp: 6, colonies: 156 },
      { dilutionExp: 7, colonies: 14 }, // too few to count
    ])
    const cfu = cfuPerMl(plates, volume)
    expect(cfu).toBeCloseTo(1.56e9, -3)
    expectSolution(c, String(cfu))
    for (const alias of ['1.56e9', '1560000000', '1.56x10^9', '1.56×10^9', '1.56*10^9']) expect(checkAnswer(c, alias), alias).toBe(true)
  })

  it("7. The Survivor's Plasmid - the antibiotic whose gene carries the insert", () => {
    const c = get('plasmid')
    const gene = /inside the (\w+)-resistance gene/i.exec(story(c))?.[1]
    expect(gene).toBe('tetracycline')
    expectSolution(c, gene!)
    expect(checkAnswer(c, 'tet')).toBe(true)
  })

  it('8. The Silent Operon - lac operon logic for strains A-F', () => {
    const c = get('operon')
    const strains = [...story(c).matchAll(/^[-*]?\s*\**([A-F]):\**\s*(.+)$/gm)].map((m) => ({ name: m[1], text: m[2].normalize('NFKC').toLowerCase() }))
    expect(strains.map((s) => s.name)).toEqual(['A', 'B', 'C', 'D', 'E', 'F'])

    const expressed = ({ text }: { text: string }) => {
      const noRepressor = /laci[−-]|no functional repressor/.test(text) // lacI-
      const operatorMutant = /lacoc|operator cannot bind/.test(text) //    lacO^c
      const superRepressor = /lacis|cannot bind allolactose/.test(text) // lacI^s
      const noEnzyme = /lacz[−-]/.test(text) //                           lacZ-
      const lactose = /lactose present/.test(text)
      const highGlucose = /high glucose|glucose present/.test(text)
      // repressor sits on the operator unless it is missing, cannot bind, or lactose (allolactose) removes it
      const repressed = !noRepressor && !operatorMutant && !(lactose && !superRepressor)
      const camp = !highGlucose // glucose lowers cAMP -> CAP cannot activate
      return !repressed && camp && !noEnzyme
    }
    const computed = strains.map((s) => (expressed(s) ? '1' : '0')).join('')
    expect(computed).toBe('111000')
    expectSolution(c, computed)
  })

  it('9. The Outbreak Sequencer - isolate with a premature in-frame stop', () => {
    const c = get('outbreak')
    expect(c.files?.length).toBeGreaterThan(0)
    const file = path.join(process.cwd(), 'public', c.files![0])
    expect(fs.existsSync(file), `${file} is missing - run npm run generate:fasta`).toBe(true)
    const ids = findPrematureStopIds(fs.readFileSync(file, 'utf8'))
    expect(ids, 'exactly one isolate must have a premature in-frame stop').toHaveLength(1)
    expectSolution(c, ids[0])
    expect(c.answers[0]).toBe(ids[0])
  })

  it('10. The DNA Cipher - 2-bit DNA to ASCII', () => {
    const c = get('cipher')
    const decoded = decodeTwoBitDna(data(c))
    expect(decoded).toBe('HELIX')
    expectSolution(c, decoded)
  })
})

describe('every challenge', () => {
  it.each(challenges.map((c) => [c.id, c] as const))('%s: every listed answer is accepted by its own checker', (_id, c) => {
    for (const answer of c.answers) expect(checkAnswer(c, answer), `"${answer}"`).toBe(true)
  })

  it.each(challenges.map((c) => [c.id, c] as const))('%s: hint 3 reveals the first answer', (_id, c) => {
    expect(c.hints[2].toLowerCase()).toContain(c.answers[0].toLowerCase())
  })

  it('number answers parse and sit inside their own tolerance', () => {
    for (const c of challenges.filter((x) => x.match === 'number')) {
      const target = parseNumber(c.answers[0])!
      expect(withinTolerance(target, target, c.tolerance)).toBe(true)
    }
  })

  it('base points add up to 1950', () => {
    expect(challenges.reduce((sum, c) => sum + c.points, 0)).toBe(1950)
  })
})
