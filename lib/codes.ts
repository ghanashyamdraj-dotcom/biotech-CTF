import { randomInt } from 'node:crypto'

/** Team codes look like PLASMID-7K2Q: a biotech word + 4 characters that are easy to read aloud (no 0/O, 1/I/L). */
export const CODE_WORDS = [
  'PLASMID', 'CODON', 'ENZYME', 'RIBOSOME', 'GENOME', 'CLONE', 'VECTOR', 'PRIMER', 'ALLELE', 'MITOSIS',
  'CRISPR', 'LIGASE', 'EXON', 'INTRON', 'PROMOTER', 'TELOMERE', 'AMPLICON', 'ANTIBODY', 'LYSATE', 'CULTURE',
  'ELUTE', 'BUFFER', 'PIPETTE', 'ASSAY', 'NUCLEUS', 'CYTOSOL', 'MUTANT', 'PEPTIDE', 'POLYMER', 'REAGENT',
]
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function generateCode(): string {
  let suffix = ''
  for (let i = 0; i < 4; i++) suffix += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
  return `${CODE_WORDS[randomInt(CODE_WORDS.length)]}-${suffix}`
}

/** `count` new codes that clash with neither each other nor `existing`. */
export function generateUniqueCodes(count: number, existing: Iterable<string> = []): string[] {
  const taken = new Set([...existing].map((c) => c.toUpperCase()))
  const fresh: string[] = []
  while (fresh.length < count) {
    const code = generateCode()
    if (!taken.has(code)) {
      taken.add(code)
      fresh.push(code)
    }
  }
  return fresh
}

/** Forgiving login input: "plasmid 7k2q", "Plasmid–7K2Q" and "PLASMID7K2Q" all become PLASMID-7K2Q. */
export function normalizeCode(input: string): string {
  let s = input.normalize('NFKC').trim().toUpperCase().replace(/[\s_‐-―−-]+/g, '-')
  s = s.replace(/^-+|-+$/g, '')
  if (!s.includes('-') && s.length > 4) s = `${s.slice(0, -4)}-${s.slice(-4)}`
  return s
}

export interface TeamInput {
  name: string
  members: string[]
}

/**
 * Parses the "paste team names" box. One team per line:
 *   Team Rocket
 *   Team Rocket | Asha, Ravi, Meera, Kabir        (members are optional)
 *   Team Rocket <TAB> Asha <TAB> Ravi ...          (pasted straight from a spreadsheet)
 */
export function parseTeamList(text: string): { teams: TeamInput[]; errors: string[] } {
  const teams: TeamInput[] = []
  const errors: string[] = []
  const seen = new Set<string>()

  text.split(/\r?\n/).forEach((line, index) => {
    const raw = line.trim()
    if (!raw) return
    let cells: string[]
    if (raw.includes('\t')) cells = raw.split('\t')
    else if (raw.includes('|')) cells = raw.split('|')
    else cells = [raw]

    const name = cells[0].trim().replace(/\s+/g, ' ')
    const members = cells
      .slice(1)
      .flatMap((c) => c.split(/[,;]/))
      .map((m) => m.trim())
      .filter(Boolean)

    // eslint-disable-next-line no-control-regex
    if (!name || name.length > 60 || /[\u0000-\u001f]/.test(name)) {
      errors.push(`Line ${index + 1}: team name must be 1-60 characters.`)
    } else if (members.length > 8 || members.some((m) => m.length > 60)) {
      errors.push(`Line ${index + 1}: too many members, or a member name is too long.`)
    } else if (seen.has(name.toLowerCase())) {
      errors.push(`Line ${index + 1}: duplicate team name "${name}".`)
    } else {
      seen.add(name.toLowerCase())
      teams.push({ name, members })
    }
  })
  return { teams, errors }
}
