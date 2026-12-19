import { describe, expect, it } from 'vitest'
import { csvCell, toCsv } from '@/lib/csv'
import {
  CODE_ALPHABET,
  CODE_WORDS,
  generateCode,
  generateUniqueCodes,
  normalizeCode,
  parseTeamList,
} from '@/lib/codes'

describe('csv', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('plain')).toBe('plain')
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
    expect(csvCell(null)).toBe('')
    expect(csvCell(undefined)).toBe('')
    expect(csvCell(42)).toBe('42')
    expect(csvCell(-5)).toBe('-5') // numbers are never altered
  })
  it('neutralises spreadsheet formulas in text', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`)
    expect(csvCell('+1')).toBe("'+1")
    expect(csvCell('-cmd')).toBe("'-cmd")
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
  })
  it('joins rows with CRLF and ends with a newline', () => {
    expect(toCsv([['a', 'b'], [1, 'c,d']])).toBe('a,b\r\n1,"c,d"\r\n')
  })
})

describe('team codes', () => {
  it('look like WORD-XXXX with an unambiguous alphabet', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateCode()
      const [word, suffix] = code.split('-')
      expect(CODE_WORDS).toContain(word)
      expect(suffix).toHaveLength(4)
      for (const ch of suffix) expect(CODE_ALPHABET).toContain(ch)
      expect(suffix).not.toMatch(/[01OIL]/)
      expect(code).toMatch(/^[A-Z]+-[A-Z2-9]{4}$/)
    }
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/)
  })
  it('are unique and avoid existing codes', () => {
    const existing = ['PLASMID-AAAA', 'CODON-BBBB']
    const fresh = generateUniqueCodes(500, existing)
    expect(new Set(fresh).size).toBe(500)
    for (const e of existing) expect(fresh).not.toContain(e)
  })
  it('no code word is a starter challenge answer', () => {
    for (const word of CODE_WORDS) expect(['HELIX', 'MAGICDNA']).not.toContain(word)
  })
  it('login input is forgiving', () => {
    for (const input of ['plasmid-7k2q', ' PLASMID-7K2Q ', 'plasmid 7k2q', 'Plasmid–7K2Q', 'PLASMID7K2Q', 'plasmid_7k2q']) {
      expect(normalizeCode(input), input).toBe('PLASMID-7K2Q')
    }
  })
})

describe('parseTeamList', () => {
  it('reads one team per line, skipping blanks', () => {
    const { teams, errors } = parseTeamList('Alpha\n\n  Beta Squad  \r\nGamma')
    expect(errors).toEqual([])
    expect(teams.map((t) => t.name)).toEqual(['Alpha', 'Beta Squad', 'Gamma'])
    expect(teams[0].members).toEqual([])
  })
  it('reads optional members after a | or tabs', () => {
    const { teams } = parseTeamList('Alpha | Asha, Ravi; Meera\nBeta\tKabir\tLina, Omar')
    expect(teams[0]).toEqual({ name: 'Alpha', members: ['Asha', 'Ravi', 'Meera'] })
    expect(teams[1]).toEqual({ name: 'Beta', members: ['Kabir', 'Lina', 'Omar'] })
  })
  it('reports duplicates and bad lines but keeps the good ones', () => {
    const { teams, errors } = parseTeamList(`Alpha\nalpha\n${'x'.repeat(61)}\nGamma`)
    expect(teams.map((t) => t.name)).toEqual(['Alpha', 'Gamma'])
    expect(errors).toHaveLength(2)
    expect(errors[0]).toMatch(/Line 2.*duplicate/)
    expect(errors[1]).toMatch(/Line 3/)
  })
})
