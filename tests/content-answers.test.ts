/**
 * Re-computes every answer FROM THE CHALLENGE DATA in content/challenges.ts (and the reserve question in content/reserve.ts)
 * and checks it against `answers[0]` - for EVERY version of every challenge. The data is parsed out of the very text the
 * teams see, so if you edit a sequence, a table or a gel, these tests tell you immediately whether your `answers` still
 * match - and, for the harder puzzles, whether the puzzle still has exactly ONE solution.
 *
 * They find challenges by `id`. If you rename an id, or replace a puzzle with a different kind of puzzle,
 * update (or delete) the matching test below. New challenges with new ids are still checked structurally
 * by tests/content-structure.test.ts.
 */
import { describe, expect, it } from 'vitest'
import { challenges } from '@/content/challenges'
import { reserveChallenge } from '@/content/reserve'
import { checkAnswer, parseNumber, withinTolerance } from '@/lib/answers'
import { CODON_TABLE, digestLinear, findMotif, reverseComplement, translate } from '@/lib/bio'
import { asText } from '@/lib/text'
import type { Challenge } from '@/lib/types'
import { allVariants } from '@/lib/variants'

function get(id: string): Challenge {
  const c = challenges.find((x) => x.id === id)
  if (!c) throw new Error(`Challenge "${id}" was not found in content/challenges.ts. If you renamed it, update this test.`)
  return c
}
const story = (c: Challenge) => asText(c.story)
const data = (c: Challenge) => asText(c.data ?? '')
const lines = (c: Challenge) => data(c).split('\n')

/** Runs `fn` once for every version of the challenge, and says which version a failure came from. */
function eachVersion(id: string, fn: (c: Challenge, version: number) => void) {
  const versions = allVariants(get(id))
  expect(versions.length, `${id} should have 5 versions`).toBe(5)
  versions.forEach((c, i) => {
    try {
      fn(c, i + 1)
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      throw new Error(`${id}, version ${i + 1}: ${message}`, { cause: e })
    }
  })
}

/** The computed solution must be accepted by the real checker AND be the listed (first) answer. */
function expectSolution(c: Challenge, computedFlag: string) {
  expect(checkAnswer(c, computedFlag), `computed "${computedFlag}" is not accepted by the checker`).toBe(true)
  expect(
    checkAnswer({ match: c.match, answers: [c.answers[0]], tolerance: c.tolerance }, computedFlag),
    `computed "${computedFlag}" does not match answers[0] = "${c.answers[0]}"`,
  ).toBe(true)
  expect(c.answers[0], 'answers[0] must be the full FLAG{...}').toBe(computedFlag)
}
const flag = (core: string | number) => `FLAG{${core}}`

const complement = (s: string) => [...s].map((b) => ({ A: 'T', T: 'A', G: 'C', C: 'G' })[b as 'A']).join('')
const reverse = (s: string) => [...s].reverse().join('')
const gcCount = (s: string) => [...s].filter((b) => b === 'G' || b === 'C').length
const permutations = <T,>(items: T[]): T[][] =>
  items.length <= 1 ? [items] : items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((p) => [x, ...p]))

describe('the standard genetic code is what the codon table in question 3 is checked against', () => {
  it('64 codons, 3 stops, and the usual anchors', () => {
    expect(Object.keys(CODON_TABLE)).toHaveLength(64)
    expect(Object.values(CODON_TABLE).filter((a) => a === '*')).toHaveLength(3)
    expect([CODON_TABLE.ATG, CODON_TABLE.TGG, CODON_TABLE.TAA, CODON_TABLE.TAG, CODON_TABLE.TGA]).toEqual(['M', 'W', '*', '*', '*'])
    expect(new Set(Object.values(CODON_TABLE).filter((a) => a !== '*')).size).toBe(20)
  })
})

describe('answers re-computed from the challenge data (every version)', () => {
  it('1. The DNA Transcription File - template strand to mRNA', () => {
    eachVersion('dna-transcription', (c) => {
      const template = /3'-([ACGT]+)-5'/.exec(data(c))?.[1]
      expect(template, "no 3'-...-5' template strand found in the data").toBeTruthy()
      expect(template!.length).toBeGreaterThanOrEqual(12)
      expect(template!.length).toBeLessThanOrEqual(15)
      // template is shown 3'->5', so the complement read left-to-right is already 5'->3'
      const mrna = complement(template!).replace(/T/g, 'U')
      expect(mrna).not.toMatch(/T/) // no DNA base kept in the RNA
      expect(mrna).toHaveLength(template!.length)
      expectSolution(c, flag(mrna))
      // the typical mistakes are all rejected
      expect(checkAnswer(c, reverse(mrna)), 'reversed').toBe(false)
      expect(checkAnswer(c, complement(template!)), 'DNA complement with T').toBe(false)
      expect(checkAnswer(c, template!), 'the template itself').toBe(false)
      expect(checkAnswer(c, reverseComplement(template!).replace(/T/g, 'U')), 'reverse complement').toBe(false)
      // every accepted spelling
      for (const ok of [mrna, flag(mrna), flag(mrna.toLowerCase()), `BIO{${mrna}}`, ` ${mrna} `, `5'-${mrna}-3'`]) expect(checkAnswer(c, ok), ok).toBe(true)
    })
  })

  it('2. The Restriction Enzyme Investigation - exact EcoRI sites', () => {
    eachVersion('ecori-sites', (c) => {
      const seq = data(c).trim()
      expect(seq).toMatch(/^[ACGT]+$/)
      expect(seq.length).toBeGreaterThanOrEqual(100)
      expect(seq.length).toBeLessThanOrEqual(150)
      const sites = findMotif(seq, 'GAATTC')
      expect(sites.length).toBeGreaterThanOrEqual(5)
      expect(sites.length).toBeLessThanOrEqual(10)
      // GAATTC is its own reverse complement: the other strand has the same sites, which must not be counted twice
      expect(reverseComplement('GAATTC')).toBe('GAATTC')
      expect(findMotif(reverseComplement(seq), 'GAATTC')).toHaveLength(sites.length)
      // sites never overlap, so every cut is a separate site
      sites.slice(1).forEach((s, i) => expect(s - sites[i]).toBeGreaterThanOrEqual(6))
      // look-alikes (exactly one base different) are present, and none of them is counted
      const lookAlikes = [...seq.matchAll(/(?=([ACGT]{6}))/g)].map((m) => m[1]).filter((w) => w !== 'GAATTC' && [...w].filter((b, i) => b !== 'GAATTC'[i]).length === 1)
      expect(lookAlikes.length).toBeGreaterThanOrEqual(5)
      expectSolution(c, flag(sites.length))
      // linear DNA: n sites -> n cuts -> n+1 fragments; the fragment count is NOT the answer
      expect(digestLinear(seq, 'GAATTC', 1)).toHaveLength(sites.length + 1)
      expect(checkAnswer(c, flag(sites.length + 1))).toBe(false)
      expect(checkAnswer(c, flag(sites.length - 1))).toBe(false)
      // hint 3 lists the real positions (1-based)
      for (const s of sites) expect(c.hints[2]).toContain(String(s + 1))
    })
  })

  it('3. The Hidden Protein Message - coding DNA to one-letter protein', () => {
    eachVersion('protein-message', (c) => {
      const dna = /5'-([ACGT]+)-3'/.exec(data(c))?.[1]
      expect(dna).toBeTruthy()
      expect(dna!.length % 3).toBe(0)
      expect(dna!.length / 3).toBeGreaterThanOrEqual(7)
      expect(dna!.length / 3).toBeLessThanOrEqual(8)
      const protein = translate(dna!)
      expect(protein, 'a stop codon would end the word').not.toMatch(/\*/)
      expect(protein).toMatch(/^[ACDEFGHIKLMNPQRSTVWY]{7,8}$/) // only the 20 standard one-letter codes
      expectSolution(c, flag(protein))
      expect(data(c)).toContain(`HIDDEN WORD: ${protein.length} letters`)
      // the table printed in the data block is the full standard code: 64 distinct codons, each with the right letter
      const printed = [...data(c).matchAll(/\b([ACGU]{3}) (STOP|[A-Z])(?=\s)/g)].map((m) => [m[1], m[2]] as const)
      expect(printed).toHaveLength(64)
      expect(new Set(printed.map(([codon]) => codon)).size).toBe(64)
      for (const [codon, aa] of printed) expect(aa, codon).toBe(CODON_TABLE[codon.replace(/U/g, 'T')] === '*' ? 'STOP' : CODON_TABLE[codon.replace(/U/g, 'T')])
      // the answer word does not appear anywhere the teams can read before solving
      expect((story(c) + data(c)).toUpperCase()).not.toContain(protein)
    })
  })

  it('4. The Gene Switch - hysteresis', () => {
    eachVersion('gene-switch', (c) => {
      const upper = Number(/UPPER THRESHOLD[^:]*:\s*(\d+)/.exec(data(c))?.[1])
      const lower = Number(/LOWER THRESHOLD[^:]*:\s*(\d+)/.exec(data(c))?.[1])
      const inputs = (/^VALUE\s+(.+)$/m.exec(data(c))?.[1] ?? '').trim().split(/\s+/).map(Number)
      expect(upper).toBeGreaterThan(lower)
      expect(data(c)).toMatch(/STARTING STATE\s*:\s*OFF/)
      expect(inputs.length).toBeGreaterThanOrEqual(8)
      expect(inputs.length).toBeLessThanOrEqual(10)
      expect(inputs.every((x) => Number.isFinite(x))).toBe(true)

      let state = 0 // initial OFF
      const states = inputs.map((x) => {
        if (x >= upper) state = 1
        else if (x <= lower) state = 0
        return state // between the thresholds: unchanged
      })
      const between = inputs.filter((x) => x > lower && x < upper)
      expect(between.length, 'needs values between the thresholds so the memory matters').toBeGreaterThanOrEqual(2)
      expect(states.filter((s, i) => i > 0 && s !== states[i - 1]).length, 'several ON/OFF transitions').toBeGreaterThanOrEqual(3)
      expect(inputs).toContain(upper) // the "reaches" boundary is exercised
      expect(inputs).toContain(lower) // the "falls to" boundary is exercised
      expectSolution(c, flag(states.join('')))
      // the usual wrong readings give different strings, and are rejected
      const noMemory = inputs.map((x) => (x >= upper ? '1' : '0')).join('')
      const aboveLower = inputs.map((x) => (x > lower ? '1' : '0')).join('')
      for (const wrong of [noMemory, aboveLower]) {
        expect(wrong).not.toBe(states.join(''))
        expect(checkAnswer(c, flag(wrong))).toBe(false)
      }
      // hint 3 narrates every input correctly
      expect(c.hints[2]).toContain(states.join(' '))
    })
  })

  it('5. The Contaminated Cafeteria - attack rates and relative risk', () => {
    eachVersion('cafeteria', (c) => {
      const header = lines(c).find((l) => /^ID\s/.test(l))!
      const foods = header.trim().split(/\s+/).slice(1, -1)
      expect(foods).toHaveLength(5)
      expect(new Set(foods).size).toBe(5)
      const patients = [...data(c).matchAll(/^(P\d+)((?:\s+(?:Yes|No)){6})\s*$/gm)].map((m) => ({
        id: m[1],
        cells: m[2].trim().split(/\s+/).map((x) => x === 'Yes'),
      }))
      expect(patients.length).toBeGreaterThanOrEqual(18)
      expect(patients.length).toBeLessThanOrEqual(22)
      expect(new Set(patients.map((p) => p.id)).size).toBe(patients.length)
      expect(story(c)).toContain(`${patients.length} students`)

      const stats = foods.map((food, i) => {
        const exposed = patients.filter((p) => p.cells[i])
        const unexposed = patients.filter((p) => !p.cells[i])
        const ie = exposed.filter((p) => p.cells[5]).length
        const iu = unexposed.filter((p) => p.cells[5]).length
        expect(exposed.length, `${food}: nobody ate it`).toBeGreaterThan(0)
        expect(unexposed.length, `${food}: everybody ate it`).toBeGreaterThan(0)
        expect(iu, `${food}: no ill person among the unexposed would make the RR undefined`).toBeGreaterThan(0)
        return { food, ie, ne: exposed.length, iu, nu: unexposed.length, rr: ie / exposed.length / (iu / unexposed.length) }
      })
      const ranked = [...stats].sort((a, b) => b.rr - a.rr)
      const [top, second] = ranked
      expect(top.rr, 'the top food must be clearly ahead').toBeGreaterThan(second.rr * 1.5)
      expect(new Set(stats.map((s) => s.rr.toFixed(1))).size, 'no ties at one decimal').toBe(stats.length)
      // rounding is safe: the exact RR is not near a rounding boundary, and rounding the attack rates first gives the same answer
      const scaled = top.rr * 10
      expect(Math.abs(scaled - Math.floor(scaled) - 0.5)).toBeGreaterThan(0.1)
      for (const dp of [0, 1, 2, 3]) {
        const p = 10 ** dp
        const ae = Math.round((top.ie / top.ne) * 100 * p) / p
        const au = Math.round((top.iu / top.nu) * 100 * p) / p
        expect((ae / au).toFixed(1), `rounded to ${dp} dp first`).toBe(top.rr.toFixed(1))
      }
      expect(top.food).toBe(top.food.toUpperCase())
      expectSolution(c, flag(`${top.food}_${top.rr.toFixed(1)}`))
      // design traps: another food was eaten by MORE of the ill people, so "most ill people ate it" is wrong
      expect(stats.some((s) => s.food !== top.food && s.ie > top.ie)).toBe(true)
      // wrong food, or wrong rounding, is rejected
      expect(checkAnswer(c, flag(`${second.food}_${top.rr.toFixed(1)}`))).toBe(false)
      expect(checkAnswer(c, flag(`${top.food}_${top.rr.toFixed(2)}`))).toBe(false)
      // hint 3 quotes every food's RR correctly
      expect(c.hints[2]).toContain(`so RR = ${top.rr.toFixed(1)}`)
      for (const s of stats.filter((x) => x.food !== top.food)) expect(c.hints[2], s.food).toContain(`${s.food} ${s.rr.toFixed(1)}`)
    })
  })

  it('6. The Lost Contigs - exactly one complete assembly', () => {
    eachVersion('lost-contigs', (c) => {
      const contigs = Object.fromEntries([...data(c).matchAll(/^(S\d+)\s+([ACGT]+)\s*$/gm)].map((m) => [m[1], m[2]]))
      const ids = Object.keys(contigs)
      expect(ids).toHaveLength(6)
      for (const id of ids) expect(contigs[id].length, id).toBeGreaterThanOrEqual(10)
      const overlap = (a: string, b: string) => {
        let best = 0
        for (let k = 3; k <= Math.min(a.length, b.length); k++) if (a.slice(-k) === b.slice(0, k)) best = k
        return best
      }
      // no contig sits inside another one
      for (const a of ids) for (const b of ids) if (a !== b) expect(contigs[b].includes(contigs[a]), `${a} inside ${b}`).toBe(false)
      // every ordering that uses each contig once and overlaps by >= 3 at every join
      const valid = permutations(ids).filter((order) => order.slice(1).every((id, i) => overlap(contigs[order[i]], contigs[id]) >= 3))
      expect(valid, 'exactly one complete assembly must exist').toHaveLength(1)
      const order = valid[0]
      const overlaps = order.slice(1).map((id, i) => overlap(contigs[order[i]], contigs[id]))
      expect(Math.min(...overlaps)).toBeGreaterThanOrEqual(3)
      expect(Math.max(...overlaps)).toBeLessThanOrEqual(5)
      const assembled = order.reduce((acc, id, i) => (i === 0 ? contigs[id] : acc + contigs[id].slice(overlaps[i - 1])), '')
      expect(c.hints[2]).toContain(assembled)
      expect(c.hints[2]).toContain(`${assembled.length}-base`)
      expect(c.hints[2]).toContain(`overlaps of ${overlaps.join(', ')} bases`)
      expectSolution(c, flag(order.join('_')))
      // misleading overlaps exist between contigs that are NOT neighbours in the real order
      const decoys = ids.flatMap((a) => ids.filter((b) => a !== b && overlap(contigs[a], contigs[b]) >= 3 && order.indexOf(b) !== order.indexOf(a) + 1))
      expect(decoys.length).toBeGreaterThanOrEqual(3)
      // the hint "one contig has a start no other contig's end matches" is true, and it is the first one
      const heads = ids.filter((b) => ids.every((a) => a === b || overlap(contigs[a], contigs[b]) < 3))
      expect(heads).toEqual([order[0]])
      // partial or reordered answers are rejected
      expect(checkAnswer(c, flag(order.slice(0, -1).join('_')))).toBe(false)
      expect(checkAnswer(c, flag([...order].reverse().join('_')))).toBe(false)
      expect(checkAnswer(c, flag([order[1], order[0], ...order.slice(2)].join('_')))).toBe(false)
      // the example in the story is not an answer
      expect(story(c)).toContain('S5_S2_S6_S1_S4_S3')
      expect(order.join('_')).not.toBe('S5_S2_S6_S1_S4_S3')
    })
  })

  it('7. The Lac Operon Laboratory - lactose present AND glucose absent', () => {
    eachVersion('lac-operon', (c) => {
      const stages = [...data(c).matchAll(/^\s*(\d)\s+(Yes|No)\s+(Yes|No)\s*$/gm)].map((m) => ({ n: Number(m[1]), lactose: m[2] === 'Yes', glucose: m[3] === 'Yes' }))
      expect(stages.map((s) => s.n)).toEqual([1, 2, 3, 4, 5])
      // each stage on its own: repressor lifted by lactose, CAP-cAMP active only without glucose
      const digits = stages.map((s) => {
        const repressorBlocking = !s.lactose
        const capActive = !s.glucose
        return !repressorBlocking && capActive ? '1' : '0'
      })
      expect(new Set(stages.map((s) => `${s.lactose}/${s.glucose}`)).size, 'all four combinations are tested').toBe(4)
      expect(digits.join('')).toMatch(/1/) // not an all-OFF answer
      expect(story(c)).toMatch(/ON only when lactose is present AND glucose is absent/)
      expectSolution(c, flag(digits.join('')))
      expect(checkAnswer(c, flag(digits.map((d) => (d === '1' ? '0' : '1')).join('')))).toBe(false)
      expect(digits.join('')).not.toBe('10101') // the example in the story
    })
  })

  describe('8. The Inheritance Investigation - pedigree, disease and probability', () => {
    type Model = 'AD' | 'AR' | 'XLD' | 'XLR' | 'MITO' | 'Y'
    type Status = 'A' | 'C' | 'N' // affected / carrier (unaffected, has the variant) / clear (unaffected, tested negative)
    type Person = { sex: 'M' | 'F'; status: Status }
    const SYMBOL: Record<string, Person> = {
      '[ ]': { sex: 'M', status: 'N' }, '[#]': { sex: 'M', status: 'A' }, '[/]': { sex: 'M', status: 'C' },
      '( )': { sex: 'F', status: 'N' }, '(#)': { sex: 'F', status: 'A' }, '(/)': { sex: 'F', status: 'C' },
    }
    const KEYWORDS = ['muscle', 'red cell', 'skin', 'intellectual']

    /** Which genotypes (copies of the variant) a person of this sex and status can have under each model; [] = impossible. */
    function allowed(model: Model, p: Person): number[] {
      const { sex, status } = p
      switch (model) {
        case 'AD': return status === 'N' ? [0] : status === 'A' ? [1, 2] : []
        case 'AR': return status === 'N' ? [0] : status === 'C' ? [1] : [2]
        case 'XLR':
          if (sex === 'M') return status === 'N' ? [0] : status === 'A' ? [1] : []
          return status === 'N' ? [0] : status === 'C' ? [1] : [2]
        case 'XLD':
          if (sex === 'M') return status === 'N' ? [0] : status === 'A' ? [1] : []
          return status === 'N' ? [0] : status === 'A' ? [1, 2] : []
        case 'MITO': return status === 'N' ? [0] : [1]
        case 'Y': return sex === 'F' ? (status === 'N' ? [0] : []) : status === 'N' ? [0] : status === 'A' ? [1] : []
      }
    }
    const gives = (g: number) => (g === 0 ? [0] : g === 1 ? [0, 1] : [1]) // alleles one parent can pass on, from `g` copies

    /** Is there ANY assignment of genotypes that fits the symbols AND Mendel's rules for this model? */
    function consistent(model: Model, people: Record<string, Person>, parents: Record<string, [string, string]>): boolean {
      const names = Object.keys(people)
      const options = names.map((n) => allowed(model, people[n]))
      if (options.some((o) => o.length === 0)) return false
      const pick: Record<string, number> = {}
      const ok = (child: string): boolean => {
        const [m, f] = parents[child]
        const c = people[child], gm = pick[m], gf = pick[f]
        switch (model) {
          case 'AD':
          case 'AR': return gives(gm).some((a) => gives(gf).some((b) => a + b === pick[child]))
          case 'XLR':
          case 'XLD':
            return c.sex === 'M' ? gives(gm).includes(pick[child]) : gives(gm).some((a) => a + gf === pick[child]) // sons: X from mother only; daughters: one X from each parent
          case 'MITO': return pick[child] === gm // the mother's mitochondria go to every child
          case 'Y': return c.sex === 'M' ? pick[child] === gf : pick[child] === 0 // father to every son, never to a daughter
        }
      }
      const search = (i: number): boolean => {
        if (i === names.length) return Object.keys(parents).every(ok)
        for (const g of options[i]) {
          pick[names[i]] = g
          if (search(i + 1)) return true
        }
        return false
      }
      return search(0)
    }

    /** Is a child with this sex and number of variant copies affected? */
    const isAffected = (model: Model, sex: 'M' | 'F', copies: number): boolean => {
      if (model === 'AD' || model === 'XLD') return copies >= 1
      if (model === 'AR') return copies === 2
      if (model === 'XLR') return sex === 'M' ? copies === 1 : copies === 2
      return false
    }

    /**
     * Chance that a child of this couple is affected, from the stated assumptions: both sexes equally likely, no new mutations,
     * and the first genotype allowed for a status is the stated one (an affected parent in a dominant disorder has ONE copy).
     */
    function affectedProbability(model: Model, mother: Person, father: Person, only: 'M' | 'F' | null): number {
      const gm = allowed(model, mother)[0]
      const gf = allowed(model, father)[0]
      let total = 0
      let hit = 0
      for (const sex of ['M', 'F'] as const) {
        if (only && only !== sex) continue
        if (model === 'AD' || model === 'AR') {
          for (const a of gives(gm)) {
            for (const b of gives(gf)) {
              const w = 1 / (gives(gm).length * gives(gf).length)
              total += w
              if (isAffected(model, sex, a + b)) hit += w
            }
          }
        } else {
          // X-linked: a son has only his mother's X; a daughter also gets her father's single X
          for (const a of gives(gm)) {
            const w = 1 / gives(gm).length
            total += w
            if (isAffected(model, sex, sex === 'M' ? a : a + gf)) hit += w
          }
        }
      }
      return hit / total
    }

    it('the disease database lists 20 disorders in the right inheritance categories', () => {
      const c = get('inheritance')
      const db = [...data(c).matchAll(/^(\d\d)\s{2}(.+) \[(AD|AR|XLD|XLR|MITO)\]\n\s{4}gene: (.+?) \| (.+)$/gm)].map((m) => ({ name: m[2], pattern: m[3], gene: m[4], feature: m[5] }))
      expect(db).toHaveLength(20)
      expect(new Set(db.map((d) => d.name)).size).toBe(20)
      expect(new Set(db.map((d) => d.pattern))).toEqual(new Set(['AD', 'AR', 'XLD', 'XLR', 'MITO']))
      const expected: Record<string, string> = {
        'Cystic fibrosis': 'AR', 'Sickle cell disease': 'AR', 'Tay-Sachs disease': 'AR', Phenylketonuria: 'AR', 'Spinal muscular atrophy': 'AR',
        'Huntington disease': 'AD', 'Marfan syndrome': 'AD', Achondroplasia: 'AD', 'Neurofibromatosis type 1': 'AD', 'Familial hypercholesterolemia': 'AD',
        'Duchenne muscular dystrophy': 'XLR', 'Hemophilia A': 'XLR', 'Hemophilia B': 'XLR', 'Lesch-Nyhan syndrome': 'XLR', 'G6PD deficiency': 'XLR',
        'X-linked hypophosphatemia': 'XLD', 'Incontinentia pigmenti': 'XLD',
        'Leber hereditary optic neuropathy': 'MITO', MELAS: 'MITO', MERRF: 'MITO',
      }
      for (const [name, pattern] of Object.entries(expected)) expect(db.find((d) => d.name === name)?.pattern, name).toBe(pattern)
    })

    it('every version: the pedigree fits exactly one inheritance pattern, pedigree + clue fit exactly one disease, and the probability is right', () => {
      eachVersion('inheritance', (c) => {
        const text = data(c)
        const db = [...text.matchAll(/^(\d\d)\s{2}(.+) \[(AD|AR|XLD|XLR|MITO)\]\n\s{4}gene: (.+?) \| (.+)$/gm)].map((m) => ({ name: m[2], pattern: m[3] as Model, feature: m[5] }))
        expect(db).toHaveLength(20)

        // ---- the pedigree as drawn
        const gen = (n: string) => [...(lines(c).find((l) => new RegExp(`^GEN ${n}\\s`).test(l)) ?? '').matchAll(/\[#\]|\[ \]|\[\/\]|\(\/\)|\(#\)|\( \)|<\?>/g)].map((m) => m[0])
        const g1 = gen('I'), g2 = gen('II'), g3 = gen('III')
        expect([g1.length, g2.length, g3.length]).toEqual([2, 4, 4])
        expect(g3[3]).toBe('<?>')
        const sym = (s: string) => {
          const p = SYMBOL[s]
          expect(p, `unknown symbol ${s}`).toBeTruthy()
          return p
        }
        const people: Record<string, Person> = {
          'I-1': sym(g1[0]), 'I-2': sym(g1[1]),
          'II-1': sym(g2[0]), 'II-2': sym(g2[1]), 'II-3': sym(g2[2]), 'II-4': sym(g2[3]),
          'III-1': sym(g3[0]), 'III-2': sym(g3[1]), 'III-3': sym(g3[2]),
        }
        expect(people['I-1'].sex, 'I-1 is the father').toBe('M')
        expect(people['I-2'].sex, 'I-2 is the mother').toBe('F')
        expect(people['II-3'].sex, 'II-3 and II-4 are a couple of opposite sexes').not.toBe(people['II-4'].sex)
        const [mum, dad] = people['II-3'].sex === 'F' ? (['II-3', 'II-4'] as const) : (['II-4', 'II-3'] as const)
        const parents: Record<string, [string, string]> = {
          'II-1': ['I-2', 'I-1'], 'II-2': ['I-2', 'I-1'], 'II-3': ['I-2', 'I-1'],
          'III-1': [mum, dad], 'III-2': [mum, dad], 'III-3': [mum, dad],
        }
        const legend = text
        expect(legend).toContain('do NOT carry the variant')
        expect(legend).toContain('[/] (/) carrier')

        const models: Model[] = ['AD', 'AR', 'XLD', 'XLR', 'MITO', 'Y']
        const fits = models.filter((m) => consistent(m, people, parents))
        expect(fits, 'exactly one inheritance pattern fits the pedigree').toHaveLength(1)
        const pattern = fits[0]

        // ---- the clue: it matches several diseases overall, but only one of them follows the pedigree's pattern
        const clue = (/^\*\*Clue from the laboratory:\*\* (.+)$/m.exec(story(c))?.[1] ?? '').toLowerCase()
        expect(clue).toBeTruthy()
        const keywords = KEYWORDS.filter((k) => clue.includes(k))
        expect(keywords, 'the clue names exactly one keyword the database can match').toHaveLength(1)
        const byClue = db.filter((d) => d.feature.toLowerCase().includes(keywords[0]))
        expect(byClue.length, 'the clue alone is not enough').toBeGreaterThan(1)
        expect(new Set(byClue.map((d) => d.pattern)).size, 'the diseases matching the clue follow different patterns').toBeGreaterThan(1)
        const both = byClue.filter((d) => d.pattern === pattern)
        expect(both, 'pedigree + clue identify exactly one disease').toHaveLength(1)
        expect(db.filter((d) => d.pattern === pattern).length, 'the pattern alone is not enough').toBeGreaterThan(1)

        // ---- the probability, from the couple the story names
        const sentence = story(c)
        const only = /next child is a \*\*boy\*\*/.test(sentence) ? 'M' : /next child is a \*\*girl\*\*/.test(sentence) ? 'F' : null
        if (only === null) expect(sentence).toContain('sex is not yet known')
        expect(sentence).toMatch(/equally likely to be a boy or a girl|ultrasound shows/)
        const p = affectedProbability(pattern, people[mum], people[dad], only)
        const pct = Math.round(p * 1000) / 10
        expect(Number.isInteger(pct), 'a whole-number percentage').toBe(true)
        const name = both[0].name.toUpperCase().replace(/ /g, '_')
        expectSolution(c, flag(`${name}_${pct}%`))
        // a look-alike disease of another pattern, or the other probability, is rejected
        expect(checkAnswer(c, flag(`${name}_${pct === 25 ? 50 : 25}%`))).toBe(false)
        expect(checkAnswer(c, flag(name))).toBe(false)
        const rival = byClue.find((d) => d.pattern !== pattern)!
        expect(checkAnswer(c, flag(`${rival.name.toUpperCase().replace(/ /g, '_')}_${pct}%`))).toBe(false)
      })
    })

    it('the probability maths is right on textbook crosses', () => {
      const m = (sex: 'M' | 'F', status: Status): Person => ({ sex, status })
      expect(affectedProbability('XLR', m('F', 'C'), m('M', 'N'), null)).toBe(0.25) // carrier mother x unaffected father
      expect(affectedProbability('XLR', m('F', 'C'), m('M', 'N'), 'M')).toBe(0.5) //   ... sons
      expect(affectedProbability('XLR', m('F', 'C'), m('M', 'N'), 'F')).toBe(0) //     ... daughters
      expect(affectedProbability('XLR', m('F', 'C'), m('M', 'A'), null)).toBe(0.5) //  carrier mother x affected father
      expect(affectedProbability('AR', m('F', 'C'), m('M', 'C'), null)).toBe(0.25)
      expect(affectedProbability('AR', m('F', 'C'), m('M', 'A'), null)).toBe(0.5)
      expect(affectedProbability('AD', m('F', 'N'), m('M', 'A'), null)).toBe(0.5)
      expect(affectedProbability('XLD', m('F', 'N'), m('M', 'A'), 'F')).toBe(1) //     affected father: every daughter
      expect(affectedProbability('XLD', m('F', 'N'), m('M', 'A'), 'M')).toBe(0) //     ... and no son
    })
  })

  it('9. The Primer Design Lab - GC screen, antiparallel match, Wallace Tm', () => {
    eachVersion('primer-lab', (c) => {
      const primers = Object.fromEntries([...data(c).matchAll(/^(S\d)\s+5'-([ACGT]+)-3'\s*$/gm)].map((m) => [m[1], m[2]]))
      const template = /^3'-([ACGT]+)-5'\s*$/m.exec(data(c))?.[1] as string
      const ids = Object.keys(primers)
      expect(ids).toEqual(['S1', 'S2', 'S3', 'S4', 'S5', 'S6'])
      expect(template).toBeTruthy()
      for (const id of ids) expect(primers[id], id).toHaveLength(20)
      expect(new Set(Object.values(primers)).size).toBe(6)

      const gcPct = (s: string) => (gcCount(s) / s.length) * 100
      const tm = (s: string) => 2 * [...s].filter((b) => b === 'A' || b === 'T').length + 4 * gcCount(s)

      // stage 1: exactly three survive; the other three are clearly outside the window (no borderline calculations)
      const survivors = ids.filter((id) => gcPct(primers[id]) >= 40 && gcPct(primers[id]) <= 60)
      expect(survivors).toHaveLength(3)
      for (const id of ids.filter((x) => !survivors.includes(x))) expect(gcPct(primers[id]) <= 30 || gcPct(primers[id]) >= 70, `${id} is borderline`).toBe(true)
      const nums = survivors.map((s) => Number(s.slice(1)))
      expect(nums[2] - nums[0] === 2, 'S1_S2_S3 style answers are too easy to guess').toBe(false)

      // stage 2: a primer (5'->3') binds the template (shown 3'->5') when it is its base-by-base complement, left to right
      const binds = (id: string) => template.includes(complement(primers[id]))
      const matching = survivors.filter(binds)
      expect(matching, 'exactly one surviving candidate matches the target').toHaveLength(1)
      const winner = matching[0]
      expect(tm(primers[winner])).toBeGreaterThanOrEqual(58)
      expect(tm(primers[winner])).toBeLessThanOrEqual(62)
      expect(survivors.filter((id) => binds(id) && tm(primers[id]) >= 58 && tm(primers[id]) <= 62), 'only one primer passes every criterion').toEqual([winner])

      // the traps behind the stage-2 hint
      const rejectedThatBind = ids.filter((id) => !survivors.includes(id) && binds(id))
      expect(rejectedThatBind.length, 'a GC-rejected primer also matches the target').toBeGreaterThanOrEqual(1)
      const backwards = survivors.filter((id) => id !== winner && primers[id] === reverse(primers[winner]))
      expect(backwards, 'a survivor is the winner written backwards (the antiparallel mistake)').toHaveLength(1)
      expect(template.includes(reverseComplement(primers[backwards[0]])), "the backwards primer matches if you forget the template is 3'->5'").toBe(true)
      const mismatched = survivors.filter((id) => id !== winner && id !== backwards[0])
      expect(mismatched).toHaveLength(1)
      expect([...primers[mismatched[0]]].filter((b, i) => b !== primers[winner][i])).toHaveLength(1) // one mismatch from the winner

      const answer = `${survivors.join('_')}_${winner}_${tm(primers[winner])}`
      expectSolution(c, flag(answer))
      // hint 3 describes this version correctly
      expect(c.hints[2]).toContain(`Only ${winner} is complementary`)
      expect(c.hints[2]).toContain(`${backwards[0]} is ${winner} written backwards, ${mismatched[0]} has one mismatch`)
      expect(c.hints[2]).toContain(`Tm = 2 × ${20 - gcCount(primers[winner])} + 4 × ${gcCount(primers[winner])} = ${tm(primers[winner])}`)
      // Tm is on the flag exactly; stage 1 alone is not a full answer
      expect(checkAnswer(c, flag(survivors.join('_')))).toBe(false)
      expect(checkAnswer(c, flag(`${survivors.join('_')}_${winner}_${tm(primers[winner]) + 2}`))).toBe(false)
      expect(checkAnswer(c, flag(`${survivors.join('_')}_${backwards[0]}_${tm(primers[backwards[0]])}`))).toBe(false)
      // the example in the story is not an answer
      expect(story(c)).toContain('S2_S4_S5_S4_60')
      expect(answer).not.toBe('S2_S4_S5_S4_60')
    })
  })

  it('10. The Restriction Gel Investigation - one pair of recognition sequences explains the gel', () => {
    eachVersion('restriction-gel', (c) => {
      // --- the sequence
      const rows = [...data(c).matchAll(/^\s*(\d+)\s+((?:[ACGT]{10}\s?){5})\s+(\d+)\s*$/gm)]
      const seq = rows.map((m) => m[2].replace(/\s/g, '')).join('')
      expect(rows.map((m) => [Number(m[1]), Number(m[3])])).toEqual([[1, 50], [51, 100]])
      expect(seq).toMatch(/^[ACGT]+$/)
      expect(seq.length).toBe(100)

      // --- the gel, parsed back out of the text exactly as a team would read it
      const gelRows = lines(c).filter((l) => /^\s*\d+ bp \|/.test(l))
      expect(gelRows).toHaveLength(10)
      const lanes: { sizes: number[]; labelled: number | null }[] = Array.from({ length: 5 }, () => ({ sizes: [], labelled: null }))
      for (const row of gelRows) {
        const size = Number(/^\s*(\d+) bp/.exec(row)![1])
        const cells = row.split('|').slice(1, 6)
        expect(cells).toHaveLength(5)
        cells.forEach((cell, lane) => {
          if (/[=#]/.test(cell)) {
            lanes[lane].sizes.push(size)
            if (cell.includes('#')) {
              expect(lanes[lane].labelled, `lane ${lane} has two labelled bands`).toBeNull()
              lanes[lane].labelled = size
            }
          }
        })
      }
      const [ladder, uncut, laneX, laneY, laneXY] = lanes
      expect(ladder.sizes.sort((a, b) => a - b)).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
      expect(ladder.labelled).toBeNull() // the ladder is not labelled
      expect(uncut.sizes).toEqual([100])
      expect(uncut.labelled).toBe(100)
      for (const lane of [laneX, laneY, laneXY]) {
        expect(lane.sizes.reduce((a, b) => a + b, 0), 'fragments must add up to the molecule').toBe(100)
        expect(lane.labelled, "the 5' fragment is marked").not.toBeNull()
        expect(lane.sizes).toContain(lane.labelled)
        expect(new Set(lane.sizes).size, 'every band is one fragment size').toBe(lane.sizes.length)
      }
      expect(laneX.sizes.length).toBeLessThanOrEqual(3) // each enzyme cuts once or twice
      expect(laneY.sizes.length).toBeLessThanOrEqual(3)
      expect(laneX.sizes.length + laneY.sizes.length, 'one enzyme cuts once and the other twice').toBe(5)

      // --- brute force: which six-letter sequences could be enzyme X? enzyme Y?
      const key = (a: number[]) => [...a].sort((x, y) => x - y).join(',')
      const cutsOf = (motif: string) => findMotif(seq, motif).map((i) => i + 1).filter((p) => p + 5 <= seq.length) // cut falls right after the 1st base of the site
      const fragsOf = (cuts: number[]) => {
        const edges = [0, ...[...cuts].sort((a, b) => a - b), seq.length]
        return edges.slice(1).map((e, i) => e - edges[i]) // first element = the fragment holding the 5' end
      }
      const hexamers = [...Array(4096).keys()].map((n) => [...Array(6).keys()].map((k) => 'ACGT'[(n >> (2 * (5 - k))) & 3]).join(''))
      const fits = (lane: { sizes: number[]; labelled: number | null }) =>
        hexamers.filter((m) => {
          const cuts = cutsOf(m)
          if (cuts.length === 0) return false
          const f = fragsOf(cuts)
          return key(f) === key(lane.sizes) && f[0] === lane.labelled
        })
      const xCandidates = fits(laneX)
      const yCandidates = fits(laneY)
      expect(xCandidates, 'exactly one sequence explains the X lane').toHaveLength(1)
      expect(yCandidates, 'exactly one sequence explains the Y lane').toHaveLength(1)
      const [mx] = xCandidates
      const [my] = yCandidates
      expect(mx).not.toBe(my)
      // double digest agrees with both single digests
      const both = fragsOf([...cutsOf(mx), ...cutsOf(my)])
      expect(key(both)).toBe(key(laneXY.sizes))
      expect(both[0]).toBe(laneXY.labelled)
      // sites of one enzyme never share a position with the other, and no other copy of either motif exists
      expect(cutsOf(mx).filter((p) => cutsOf(my).includes(p))).toEqual([])
      expect(findMotif(seq, mx).length).toBe(cutsOf(mx).length)
      expect(findMotif(seq, my).length).toBe(cutsOf(my).length)
      // the same answer through the library digest helper (independent code path)
      expect(digestLinear(seq, mx, 1)).toEqual(fragsOf(cutsOf(mx)))
      // the enzyme that cuts twice: the other ordering of its unlabelled fragments must NOT work
      for (const [m, lane, otherM] of [[mx, laneX, my], [my, laneY, mx]] as const) {
        if (lane.sizes.length !== 3) continue
        const [a, , d] = fragsOf(cutsOf(m))
        const swapped = [a, a + d]
        expect(key(fragsOf([...swapped, ...cutsOf(otherM)])), 'the double digest rules out the swapped order').not.toBe(key(laneXY.sizes))
        expect(seq.slice(swapped[0] - 1, swapped[0] + 5) === seq.slice(swapped[1] - 1, swapped[1] + 5), 'and the sequence does too').toBe(false)
      }
      expectSolution(c, flag(`${mx}_${my}`))
      expect(checkAnswer(c, flag(`${my}_${mx}`))).toBe(false)
      expect(checkAnswer(c, flag(mx))).toBe(false)
      // hint 3 reports the real cut positions
      for (const p of [...cutsOf(mx), ...cutsOf(my)]) expect(c.hints[2], `position ${p}`).toContain(String(p))
      // the example in the story is not the answer
      expect(story(c)).toContain('GAATTC_AAGCTT')
      expect(c.answers[0]).not.toContain('GAATTC_AAGCTT')
    })
  })
})

describe('the five versions of each challenge', () => {
  it.each(challenges.map((c) => [c.id, c] as const))('%s: five versions with five different answers and five different datasets', (id, base) => {
    const versions = allVariants(base)
    expect(versions).toHaveLength(5)
    expect(new Set(versions.map((v) => v.answers[0])).size, 'answers').toBe(5)
    expect(new Set(versions.map((v) => asText(v.data ?? ''))).size, 'data').toBe(5)
    expect(new Set(versions.map((v) => v.hints[2])).size, 'hint 3 (it reveals the answer)').toBe(5)
    for (const v of versions) {
      expect(v.id).toBe(id)
      expect(v.points).toBe(base.points) // same value, same difficulty for every team
      expect(v.maxWrongAttempts).toBe(base.maxWrongAttempts)
      expect(v.match).toBe(base.match)
      expect(v.variants).toBeUndefined()
    }
    // one version's answer is never accepted for another version
    versions.forEach((v, i) => versions.forEach((w, j) => i !== j && expect(checkAnswer(v, w.answers[0]), `version ${j + 1}'s answer accepted by version ${i + 1}`).toBe(false)))
  })
})

describe('the reserve question (not in the live list)', () => {
  const c = reserveChallenge

  it('is kept out of the ten live challenges', () => {
    expect(challenges.some((x) => x.id === c.id)).toBe(false)
    expect(challenges).toHaveLength(10)
  })

  it('database matching - one correct database per researcher, five fictional decoys', () => {
    const text = asText(c.data ?? '').split('\n')
    const entries = text
      .map((l, i) => ({ l, next: text[i + 1] }))
      .filter(({ l }) => /^[A-J]  \S/.test(l))
      .map(({ l, next }) => ({ id: l[0], name: l.slice(3), desc: next.trim() }))
    expect(entries.map((e) => e.id)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'])
    const real = entries.filter((e) => !/\(fictional\)/.test(e.name))
    expect(real.map((e) => e.name).sort()).toEqual(['GenBank', 'KEGG', 'PDB', 'SRA', 'UniProt'])
    expect(entries.filter((e) => /\(fictional\)/.test(e.name))).toHaveLength(5)

    const requests = text.filter((l) => /^R\d {2}/.test(l)).map((l) => ({ id: l.slice(0, 2), text: l.slice(4) }))
    expect(requests.map((r) => r.id)).toEqual(['R1', 'R2', 'R3', 'R4', 'R5'])
    const wanted: [RegExp, string][] = [
      [/raw sequencing reads/, 'SRA'],
      [/experimentally determined 3-D structure/, 'PDB'],
      [/annotated nucleotide sequence record/, 'GenBank'],
      [/curated pathway map/, 'KEGG'],
      [/curated functional annotation of a protein/, 'UniProt'],
    ]
    const pairs = requests.map((r) => {
      const hit = wanted.filter(([re]) => re.test(r.text))
      expect(hit, r.text).toHaveLength(1)
      return `${r.id}_${entries.find((e) => e.name === hit[0][1])!.id}`
    })
    expect(new Set(pairs.map((p) => p.split('_')[1])).size).toBe(5) // each correct database used exactly once
    expect(checkAnswer(c, `FLAG{${pairs.join('_')}}`)).toBe(true)
    expect(c.answers[0]).toBe(`FLAG{${pairs.join('_')}}`)
    expect(c.hints[2].toLowerCase()).toContain(c.answers[0].toLowerCase())
  })
})

describe('every version of every challenge', () => {
  const everything = challenges.flatMap((base) => allVariants(base).map((v, i) => [`${base.id} v${i + 1}`, v] as const))

  it.each(everything)('%s: every listed answer is accepted by its own checker', (_id, c) => {
    for (const answer of c.answers) expect(checkAnswer(c, answer), `"${answer}"`).toBe(true)
  })

  it.each(everything)('%s: hint 3 reveals the first answer', (_id, c) => {
    expect(c.hints[2].toLowerCase()).toContain(c.answers[0].toLowerCase())
  })

  it.each(everything)('%s: answers[0] is the full FLAG{...}; the bare value and BIO{...} also work; nothing partial does', (_id, c) => {
    const full = c.answers[0]
    expect(full).toMatch(/^FLAG\{.+\}$/)
    const core = full.slice(5, -1)
    expect(checkAnswer(c, core)).toBe(true)
    expect(checkAnswer(c, `  ${full}  `)).toBe(true) // stray spaces at the ends
    expect(checkAnswer(c, `BIO{${core}}`)).toBe(true)
    expect(checkAnswer(c, `FLAG{${core.slice(0, -1)}}`), 'last character missing').toBe(false)
    expect(checkAnswer(c, `FLAG{}`)).toBe(false)
    expect(checkAnswer(c, `FLAG{${core}X}`), 'extra character').toBe(false)
  })

  it.each(everything)('%s: tells teams the exact flag format, and never shows its own answer', (_id, c) => {
    expect(story(c)).toMatch(/\*\*Flag format:\*\* `FLAG\{[^}]+\}`/)
    const visible = (story(c) + '\n' + data(c)).toLowerCase()
    const core = c.answers[0].slice(5, -1).toLowerCase()
    if (core.length >= 5) expect(visible, 'the answer is visible in the question').not.toContain(core) // shorter ones (like a single digit) occur by chance
    expect(story(c)).not.toContain(c.answers[0])
  })

  it.each(everything)('%s: data lines fit a laptop screen', (_id, c) => {
    // (a bare sequence with no spaces - question 2's one continuous strand - simply wraps)
    for (const line of lines(c).filter((l) => /\s/.test(l))) expect(line.length, line).toBeLessThanOrEqual(100)
  })

  it('anti-guessing: no challenge allows more than three wrong answers', () => {
    for (const c of challenges) expect(c.maxWrongAttempts, c.id).toBeLessThanOrEqual(3)
  })

  it('number answers parse and sit inside their own tolerance', () => {
    for (const [, c] of everything.filter(([, x]) => x.match === 'number')) {
      const target = parseNumber(c.answers[0])!
      expect(withinTolerance(target, target, c.tolerance)).toBe(true)
    }
  })

  it('4 easy, 3 medium and 3 hard challenges, with points rising with difficulty', () => {
    const by = (d: string) => challenges.filter((c) => c.difficulty === d)
    expect([by('Easy').length, by('Medium').length, by('Hard').length]).toEqual([4, 3, 3])
    expect(challenges.filter((c) => c.order <= 4).every((c) => c.difficulty === 'Easy')).toBe(true)
    expect(challenges.filter((c) => c.order >= 5 && c.order <= 7).every((c) => c.difficulty === 'Medium')).toBe(true)
    expect(challenges.filter((c) => c.order >= 8).every((c) => c.difficulty === 'Hard')).toBe(true)
    const max = (d: string) => Math.max(...by(d).map((c) => c.points))
    const min = (d: string) => Math.min(...by(d).map((c) => c.points))
    expect(max('Easy')).toBeLessThan(min('Medium'))
    expect(max('Medium')).toBeLessThan(min('Hard'))
  })

  it('base points add up to 2300', () => {
    expect(challenges.reduce((sum, c) => sum + c.points, 0)).toBe(2300)
  })
})
