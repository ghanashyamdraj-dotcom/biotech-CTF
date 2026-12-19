/**
 * Small biology helpers. They are used by the tests (to re-compute every challenge answer from the
 * challenge data) and by the FASTA generator. Pure functions, no secrets.
 */

const BASES = 'TCAG'
const AMINO = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG'

/** The standard genetic code: codon -> one-letter amino acid ('*' = stop). */
export const CODON_TABLE: Record<string, string> = (() => {
  const table: Record<string, string> = {}
  let i = 0
  for (const a of BASES) for (const b of BASES) for (const c of BASES) table[a + b + c] = AMINO[i++]
  return table
})()

export const STOP_CODONS = ['TAA', 'TAG', 'TGA']

const COMPLEMENT: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' }

export function reverseComplement(seq: string): string {
  return [...seq.toUpperCase()].reverse().map((b) => COMPLEMENT[b] ?? 'N').join('')
}

/** Translate whole codons from `from`; stops are written as '*' and translation continues. */
export function translate(seq: string, from = 0): string {
  let out = ''
  for (let i = from; i + 3 <= seq.length; i += 3) out += CODON_TABLE[seq.slice(i, i + 3).toUpperCase()] ?? 'X'
  return out
}

/** Translate from `from` until the first stop codon (the stop itself is not included). */
export function translateToStop(seq: string, from = 0): { protein: string; terminated: boolean } {
  let protein = ''
  for (let i = from; i + 3 <= seq.length; i += 3) {
    const aa = CODON_TABLE[seq.slice(i, i + 3).toUpperCase()] ?? 'X'
    if (aa === '*') return { protein, terminated: true }
    protein += aa
  }
  return { protein, terminated: false }
}

/** First ATG, then translate to the first in-frame stop. */
export function firstOrf(seq: string): { start: number; protein: string; terminated: boolean } | null {
  const start = seq.toUpperCase().indexOf('ATG')
  if (start < 0) return null
  return { start, ...translateToStop(seq, start) }
}

/** Start indexes (0-based) of every occurrence of `motif`. */
export function findMotif(seq: string, motif: string): number[] {
  const hits: number[] = []
  const s = seq.toUpperCase()
  const m = motif.toUpperCase()
  for (let i = s.indexOf(m); i >= 0; i = s.indexOf(m, i + 1)) hits.push(i)
  return hits
}

/**
 * Digest a linear top strand. `cutAfter` is how many bases of the motif lie before the cut
 * (EcoRI G^AATTC -> 1). Returns the fragment lengths in order.
 */
export function digestLinear(seq: string, motif: string, cutAfter: number): number[] {
  const cuts = findMotif(seq, motif).map((i) => i + cutAfter)
  const edges = [0, ...cuts, seq.length]
  const lengths: number[] = []
  for (let i = 1; i < edges.length; i++) lengths.push(edges[i] - edges[i - 1])
  return lengths
}

/** 2 bits per base (A=00 C=01 G=10 T=11), 4 bases per byte, bytes read as ASCII. */
export function decodeTwoBitDna(seq: string): string {
  const bits: Record<string, string> = { A: '00', C: '01', G: '10', T: '11' }
  const binary = [...seq.toUpperCase().replace(/[^ACGT]/g, '')].map((b) => bits[b]).join('')
  let text = ''
  for (let i = 0; i + 8 <= binary.length; i += 8) text += String.fromCharCode(parseInt(binary.slice(i, i + 8), 2))
  return text
}

/**
 * Gel ladder: migration distance is linear in log(size). Least-squares line through the ladder bands,
 * returned as a function distance(mm) -> size(bp).
 */
export function fitLogLinear(points: { dist: number; size: number }[]): (dist: number) => number {
  const n = points.length
  const xs = points.map((p) => p.dist)
  const ys = points.map((p) => Math.log(p.size))
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my)
    den += (xs[i] - mx) ** 2
  }
  const slope = num / den
  const intercept = my - slope * mx
  return (dist) => Math.exp(intercept + slope * dist)
}

/**
 * CFU/mL from serial-dilution plates. Only plates with 30-300 colonies are countable.
 * `dilutionExp` of 6 means a 10^-6 dilution. Several countable plates are averaged.
 */
export function cfuPerMl(
  plates: { dilutionExp: number; colonies: number | null }[],
  volumePlatedMl: number,
): number {
  const usable = plates.filter((p) => p.colonies !== null && p.colonies >= 30 && p.colonies <= 300)
  if (usable.length === 0) throw new Error('No countable plate (30-300 colonies)')
  const estimates = usable.map((p) => (p.colonies as number) / (Math.pow(10, -p.dilutionExp) * volumePlatedMl))
  return estimates.reduce((a, b) => a + b, 0) / estimates.length
}

// ---- FASTA ----

export interface FastaRecord {
  id: string
  description: string
  seq: string
}

export function parseFasta(text: string): FastaRecord[] {
  const records: FastaRecord[] = []
  let current: FastaRecord | null = null
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('>')) {
      const [id, ...rest] = line.slice(1).trim().split(/\s+/)
      current = { id, description: rest.join(' '), seq: '' }
      records.push(current)
    } else if (current) {
      current.seq += line.trim().toUpperCase()
    }
  }
  return records
}

/**
 * Independent solver for the FASTA challenge: translate every record from its first base (all start
 * with ATG, same frame as the reference) and report the isolates whose protein stops earlier than
 * the reference protein does.
 */
export function findPrematureStopIds(fasta: string): string[] {
  const [reference, ...isolates] = parseFasta(fasta)
  const refLength = translateToStop(reference.seq).protein.length
  return isolates.filter((r) => translateToStop(r.seq).protein.length < refLength).map((r) => r.id)
}
