import { describe, expect, it } from 'vitest'
import { checkAnswer, normalizeSequence, normalizeText, parseNumber, stripFlagWrapper } from '@/lib/answers'
import type { Challenge } from '@/lib/types'

const text = (answers: string[]): Pick<Challenge, 'match' | 'answers' | 'tolerance'> => ({ match: 'text', answers })
const sequence = (answers: string[]) => ({ match: 'sequence' as const, answers })
const exact = (answers: string[]) => ({ match: 'exact' as const, answers })
const number = (answers: string[], tolerance?: Challenge['tolerance']) => ({ match: 'number' as const, answers, tolerance })

describe('flag wrapper', () => {
  it('strips a surrounding BIO{...}', () => {
    expect(stripFlagWrapper('BIO{MAGICDNA}')).toBe('MAGICDNA')
    expect(stripFlagWrapper('  bio{ magic dna }  ')).toBe(' magic dna ')
    expect(stripFlagWrapper('MAGICDNA')).toBe('MAGICDNA')
    expect(stripFlagWrapper('BIO{unclosed')).toBe('BIO{unclosed')
  })
})

describe('text mode', () => {
  const c = text(['MAGICDNA'])
  it('is case-insensitive, trimmed and whitespace-collapsing', () => {
    expect(checkAnswer(c, 'magicdna')).toBe(true)
    expect(checkAnswer(c, '  MaGiCdNa \n')).toBe(true)
    expect(checkAnswer(text(['magnesium chloride']), '  Magnesium    CHLORIDE ')).toBe(true)
  })
  it('accepts a BIO{...} wrapper', () => {
    expect(checkAnswer(c, 'BIO{MAGICDNA}')).toBe(true)
    expect(checkAnswer(c, 'bio{ magicdna }')).toBe(true)
  })
  it('rejects wrong answers, partial answers and empty input', () => {
    expect(checkAnswer(c, 'MAGICDN')).toBe(false)
    expect(checkAnswer(c, 'MAGIC DNA')).toBe(false)
    expect(checkAnswer(c, '')).toBe(false)
    expect(checkAnswer(c, '   ')).toBe(false)
  })
  it('accepts every alias of the PCR challenge, including Unicode subscripts', () => {
    const pcr = text(['MgCl2', 'magnesium chloride', 'magnesium', 'Mg2+', 'Mg'])
    for (const ok of ['MgCl2', 'MgCl₂', 'mgcl2', 'Magnesium Chloride', 'magnesium', 'MG2+', 'Mg²⁺', 'mg']) {
      expect(checkAnswer(pcr, ok), ok).toBe(true)
    }
    for (const bad of ['Taq', 'dNTP', 'primers', 'magnes', 'Mg3+']) expect(checkAnswer(pcr, bad), bad).toBe(false)
  })
  it('accepts both aliases of the plasmid challenge', () => {
    const plasmid = text(['tetracycline', 'tet'])
    expect(checkAnswer(plasmid, 'Tetracycline')).toBe(true)
    expect(checkAnswer(plasmid, 'TET')).toBe(true)
    expect(checkAnswer(plasmid, 'ampicillin')).toBe(false)
  })
  it('normalizeText is idempotent', () => {
    expect(normalizeText(normalizeText('  A   B '))).toBe('a b')
  })
})

describe('sequence mode', () => {
  const c = sequence(['TCAGGTACGCAT'])
  it('keeps only letters A-Z, upper-cased', () => {
    expect(normalizeSequence("5'-tcag gta-3'")).toBe('TCAGGTA')
    for (const ok of [
      'TCAGGTACGCAT',
      'tcaggtacgcat',
      "5'-TCAGGTACGCAT-3'",
      '5′-TCAGGTACGCAT-3′',
      'tcag gta cgcat',
      'TCAG-GTAC-GCAT',
      'BIO{TCAGGTACGCAT}',
    ]) {
      expect(checkAnswer(c, ok), ok).toBe(true)
    }
  })
  it('rejects the wrong strand, the wrong order and empty input', () => {
    expect(checkAnswer(c, 'ATGCGTACCTGA')).toBe(false) // the original strand
    expect(checkAnswer(c, 'TACGCATGGACT')).toBe(false) // complement but not reversed
    expect(checkAnswer(c, "5'-3'")).toBe(false)
    expect(checkAnswer(c, '')).toBe(false)
  })
})

describe('exact mode', () => {
  it('is case-sensitive but trimmed', () => {
    expect(checkAnswer(exact(['111000']), '111000')).toBe(true)
    expect(checkAnswer(exact(['111000']), '  111000  ')).toBe(true)
    expect(checkAnswer(exact(['AbC']), 'AbC')).toBe(true)
    expect(checkAnswer(exact(['AbC']), 'abc')).toBe(false)
  })
  it('does not ignore spaces or digits inside the answer', () => {
    expect(checkAnswer(exact(['111000']), '111 000')).toBe(false)
    expect(checkAnswer(exact(['111000']), '11100')).toBe(false)
    expect(checkAnswer(exact(['111000']), '1110000')).toBe(false)
    expect(checkAnswer(exact(['111000']), '')).toBe(false)
  })
})

describe('parseNumber', () => {
  it.each([
    ['125', 125],
    [' 125 ', 125],
    ['-3.5', -3.5],
    ['.5', 0.5],
    ['1,250', 1250],
    ['1,560,000,000', 1.56e9],
    ['1.56e9', 1.56e9],
    ['1.56E9', 1.56e9],
    ['1.56e+9', 1.56e9],
    ['3.2e-7', 3.2e-7],
    ['1.56x10^9', 1.56e9],
    ['1.56X10^9', 1.56e9],
    ['1.56×10^9', 1.56e9],
    ['1.56*10^9', 1.56e9],
    ['1.56 × 10^9', 1.56e9],
    ['1.56 x 10 ^ 9', 1.56e9],
    ['1.56×10⁹', 1.56e9],
    ['3.2 × 10⁻⁷', 3.2e-7],
    ['10^9', 1e9],
    ['125 bp', 125],
    ['20nt', 20],
    ['1.56e9 CFU/mL', 1.56e9],
    ['1.56 x 10^9 cfu/ml', 1.56e9],
  ])('parses %s', (input, expected) => {
    expect(parseNumber(input)).toBeCloseTo(expected, 12 - Math.max(0, Math.floor(Math.log10(Math.abs(expected) || 1))))
  })

  it.each(['', 'abc', 'e9', '1.56e', '12 3', '1,56', '1,5,6', '1.56 x 10', 'about 20', '--5', '1..2', '125 bp 3'])(
    'rejects %j',
    (input) => {
      expect(parseNumber(input)).toBeNull()
    },
  )
})

describe('number mode and tolerance', () => {
  it('exact value when no tolerance is given (and abs: 0)', () => {
    const c = number(['20'], { abs: 0 })
    expect(checkAnswer(c, '20')).toBe(true)
    expect(checkAnswer(c, '20.0')).toBe(true)
    expect(checkAnswer(c, '20 nt')).toBe(true)
    expect(checkAnswer(c, '19')).toBe(false)
    expect(checkAnswer(c, '21')).toBe(false)
    expect(checkAnswer(c, '20.5')).toBe(false)
    expect(checkAnswer(number(['20']), '20')).toBe(true)
    expect(checkAnswer(number(['20']), '20.01')).toBe(false)
  })

  it('absolute tolerance (ladder: 125 +/- 5)', () => {
    const c = number(['125'], { abs: 5 })
    for (const ok of ['125', '120', '130', '124.9', '1.25e2', '127 bp']) expect(checkAnswer(c, ok), ok).toBe(true)
    for (const bad of ['119.9', '131', '250', '12.5', 'abc']) expect(checkAnswer(c, bad), bad).toBe(false)
  })

  it('relative tolerance (colony count: 1.56e9 +/- 1 %)', () => {
    const c = number(['1.56e9', '1560000000', '1.56x10^9'], { rel: 0.01 })
    for (const ok of [
      '1.56e9', '1560000000', '1,560,000,000', '1.56x10^9', '1.56×10^9', '1.56*10^9', '1.56 × 10⁹', '1.56E9',
      '1.55e9', '1.57e9', '1.5756e9', '1.5444e9', '1.56e9 CFU/mL',
    ]) {
      expect(checkAnswer(c, ok), ok).toBe(true)
    }
    for (const bad of ['1.5e9', '1.6e9', '1.56e8', '1.56e10', '156', '156000000', '1.56', 'many']) {
      expect(checkAnswer(c, bad), bad).toBe(false)
    }
  })

  it('abs OR rel: either one is enough', () => {
    const c = number(['1000'], { abs: 1, rel: 0.1 })
    expect(checkAnswer(c, '1100')).toBe(true) // within 10 %
    expect(checkAnswer(c, '900')).toBe(true)
    expect(checkAnswer(c, '1101')).toBe(false)
  })
})
