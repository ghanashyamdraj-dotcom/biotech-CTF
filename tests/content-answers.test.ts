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
import fs from 'node:fs'
import path from 'node:path'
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
      expect(c.referenceTitle).toBe('Standard genetic code')
      expect(c.referenceContent).toBeTruthy()
      // The in-page reference popup contains all 64 codons; the sequence prompt itself stays short.
      const printed = [...(c.referenceContent ?? '').matchAll(/\b([ACGU]{3}) (STOP|[A-Z])(?=\s)/g)].map((m) => [m[1], m[2]] as const)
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
      expect(c.hints[2]).toContain(states.join(''))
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
      expect(patients).toHaveLength(12)
      expect(patients.filter((p) => p.cells[5])).toHaveLength(6)
      expect(new Set(patients.map((p) => p.id)).size).toBe(patients.length)
      expect(story(c)).toContain('12 attendees')
      expect(story(c)).toContain('six became ill')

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
      expect(c.hints[2]).toContain(`= ${top.rr.toFixed(1)}.`)
      for (const s of stats.filter((x) => x.food !== top.food)) expect(c.hints[2], s.food).toContain(`${s.food} ${s.rr.toFixed(1)}`)
    })
  })

  it('6. The Lost Contigs - exactly one order with exact three-base overlaps', () => {
    eachVersion('lost-contigs', (c) => {
      const contigs = Object.fromEntries([...data(c).matchAll(/^(S\d+)\s+([ACGT]+)\s*$/gm)].map((m) => [m[1], m[2]]))
      const ids = Object.keys(contigs)
      expect(ids).toHaveLength(6)
      for (const id of ids) expect(contigs[id].length, id).toBeGreaterThanOrEqual(10)
      const overlap = (a: string, b: string) => a.slice(-3) === b.slice(0, 3) ? 3 : 0
      for (const a of ids) for (const b of ids) if (a !== b) expect(contigs[b].includes(contigs[a]), `${a} inside ${b}`).toBe(false)
      const valid = permutations(ids).filter((order) => order.slice(1).every((id, i) => overlap(contigs[order[i]], contigs[id]) === 3))
      expect(valid, 'exactly one complete assembly must exist').toHaveLength(1)
      const order = valid[0]
      const overlaps = order.slice(1).map((id, i) => overlap(contigs[order[i]], contigs[id]))
      expect(overlaps).toEqual([3, 3, 3, 3, 3])
      const assembled = order.reduce((acc, id, i) => (i === 0 ? contigs[id] : acc + contigs[id].slice(3)), '')
      expectSolution(c, flag(order.join('_')))
      expect(c.hints[2]).toContain(order.join(' → '))
      // Any exact 3-base join must be the next edge in the single valid path.
      for (const a of ids) for (const b of ids) {
        if (a !== b && overlap(contigs[a], contigs[b]) === 3) {
          expect(order.indexOf(b)).toBe(order.indexOf(a) + 1)
        }
      }
      expect(assembled.length).toBe(12 + 5 * 9)
      expect(checkAnswer(c, flag(order.slice(0, -1).join('_')))).toBe(false)
      expect(checkAnswer(c, flag([...order].reverse().join('_')))).toBe(false)
    })
  })

  it('7. The Lac Operon Laboratory - five sentence-based culture observations', () => {
    eachVersion('lac-operon', (c) => {
      const stages = lines(c).filter((l) => /^STAGE [A-E] —/.test(l))
      expect(stages).toHaveLength(5)
      const conditions = stages.map((line) => {
        const lower = line.toLowerCase()
        const lactose = !/\bno lactose\b|\bneither lactose\b/.test(lower)
        const glucose = /\bglucose\b/.test(lower) && !/glucose was omitted|glucose supplement was withheld|no glucose|neither lactose nor glucose/.test(lower)
        return { lactose, glucose }
      })
      expect(new Set(conditions.map((x) => `${x.lactose}/${x.glucose}`)).size).toBe(4)
      const digits = conditions.map((x) => x.lactose && !x.glucose ? '1' : '0').join('')
      expectSolution(c, flag(digits))
      expect(story(c)).toContain('only when lactose is present and glucose is absent')
      expect(data(c)).not.toMatch(/\bYes\b|\bNo\b(?! (?:lactose|glucose))/)
      expect(checkAnswer(c, flag(digits.split('').map((d) => d === '1' ? '0' : '1').join('')))).toBe(false)
    })
  })

  describe('8. The Inheritance Investigation - inheritance patterns and pedigrees', () => {
    it('has ten disease examples with clear inheritance classifications', () => {
      const c = get('inheritance')
      const entries = (c.referenceContent ?? '').split('\n').filter((l) => /^\d{2}\s{2}/.test(l))
      expect(entries).toHaveLength(10)
      expect(entries.every((l) => / - .+ \((AD|AR|XLR|XLD|Y-linked|MITO|IMPRINT)\)$/.test(l))).toBe(true)
    })

    it('every variant has a completed pedigree and one inheritance-pattern answer', () => {
      const expected = [
        ['X_LINKED_RECESSIVE', true],
        ['AUTOSOMAL_RECESSIVE', true],
        ['AUTOSOMAL_DOMINANT', false],
        ['X_LINKED_DOMINANT', false],
        ['Y_LINKED', false],
      ] as const
      eachVersion('inheritance', (c, version) => {
        const [pattern, hasCarriers] = expected[version - 1]
        expect(c.image).toBe(`/pedigrees/inheritance-v${version}.svg`)
        expect(fs.existsSync(path.join(process.cwd(), 'public', c.image!))).toBe(true)
        const svg = fs.readFileSync(path.join(process.cwd(), 'public', c.image!), 'utf8')
        expect(svg).toContain('<svg')
        expect(svg).toContain('II-3')
        expect(svg).toContain('II-4')
        expect(svg).not.toMatch(/next child|diamond/i)
        if (hasCarriers) expect(svg).toContain('class="carrier"')
        expect(story(c)).toContain('inheritance pattern')
        expect(story(c)).not.toMatch(/clinical clue|symptom|weakness|painful|café-au-lait/i)
        expect(c.answers[0]).toBe(flag(pattern))
        expect(c.hints[2]).toContain(flag(pattern))
        expect(checkAnswer(c, flag(pattern))).toBe(true)
        expect(checkAnswer(c, flag(`${pattern}_25%`))).toBe(false)
      })
    })
  })

  it('9. The Primer Design Lab - gated GC screening followed by target match and Tm', () => {
    eachVersion('primer-lab', (c) => {
      const primers = Object.fromEntries([...data(c).matchAll(/^(S\d)\s+5′-([ACGT]+)-3′\s*$/gm)].map((m) => [m[1], m[2]]))
      const ids = Object.keys(primers)
      expect(ids).toEqual(['S1', 'S2', 'S3', 'S4', 'S5', 'S6'])
      for (const id of ids) expect(primers[id], id).toHaveLength(20)
      expect(c.stageOneAnswers).toBeDefined()
      expect(c.stageTwoData).toBeTruthy()
      const gcPct = (seq: string) => (gcCount(seq) / seq.length) * 100
      const tm = (seq: string) => 2 * [...seq].filter((b) => b === 'A' || b === 'T').length + 4 * gcCount(seq)
      const survivors = ids.filter((id) => gcPct(primers[id]) >= 40 && gcPct(primers[id]) <= 60)
      expect(survivors).toHaveLength(3)
      expect(c.stageOneAnswers).toContain(survivors.join('_'))
      for (const id of ids.filter((x) => !survivors.includes(x))) {
        expect(gcPct(primers[id]) <= 30 || gcPct(primers[id]) >= 70, `${id} is borderline`).toBe(true)
      }
      const template = /^3′-([ACGT]+)-5′/m.exec(c.stageTwoData!)?.[1]
      expect(template).toBeTruthy()
      const binds = (id: string) => template!.includes(complement(primers[id]))
      const matching = survivors.filter(binds)
      expect(matching, 'exactly one GC-qualified primer matches the target').toHaveLength(1)
      const winner = matching[0]
      expect(tm(primers[winner])).toBeGreaterThanOrEqual(58)
      expect(tm(primers[winner])).toBeLessThanOrEqual(62)
      const core = `${winner}_${tm(primers[winner])}`
      expectSolution(c, flag(core))
      expect(c.answers[0]).toBe(flag(core))
      expect(c.hints[2]).toContain(flag(core))
      expect(c.hints[2]).toContain(survivors.join('_'))
      expect(checkAnswer(c, flag(survivors.join('_')))).toBe(false)
      expect(checkAnswer(c, flag(`${winner}_${tm(primers[winner]) + 2}`))).toBe(false)
      // Stage 2 content, target and formula are not included in the participant's initial data block.
      expect(data(c)).not.toContain('TARGET TEMPLATE')
      expect(data(c)).not.toContain('Wallace rule')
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
    const evidenceFingerprints = versions.map((v) => [asText(v.data ?? ''), v.image ?? '', asText(v.story)].join('\n'))
    expect(new Set(evidenceFingerprints).size, 'variant-specific evidence (data, image or story)').toBe(5)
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
    expect(story(c)).toMatch(/\*\*(?:Final )?[Ff]lag format:\*\* `FLAG\{[^}]+\}`/)
    const visible = (story(c) + '\n' + data(c)).toLowerCase()
    const core = c.answers[0].slice(5, -1).toLowerCase()
    if (core.length >= 5) expect(visible, 'the answer is visible in the question').not.toContain(core) // shorter ones (like a single digit) occur by chance
    expect(story(c)).not.toContain(c.answers[0])
  })

  it.each(everything)('%s: data lines fit a laptop screen', (_id, c) => {
    // (bare sequences and prose sentences simply wrap inside <pre class="whitespace-pre-wrap">)
    for (const line of lines(c).filter((l) => /\s/.test(l))) expect(line.length, line).toBeLessThanOrEqual(c.id === 'lac-operon' ? 160 : 100)
  })

  it('anti-guessing: no challenge allows more than five wrong answers', () => {
    for (const c of challenges) expect(c.maxWrongAttempts, c.id).toBeLessThanOrEqual(5)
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
