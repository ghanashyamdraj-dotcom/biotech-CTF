import { CODON_TABLE, translateToStop } from './bio'

/**
 * Seeded generator for the "Outbreak Sequencer" challenge (public/files/outbreak_samples.fasta).
 *
 * One reference ORF (ATG ... stop, no internal stop) and 8 patient isolates with 1-3 substitutions each.
 * Exactly ONE isolate has a premature, in-frame stop codon. The others are decoys:
 *   - synonymous-only isolate          (different DNA, identical protein)
 *   - missense isolate                 (one amino acid differs, full-length protein)
 *   - out-of-frame stop isolate        (a TAA/TAG/TGA appears in another frame, the real frame is fine)
 *   - 4 "mixed" isolates               (missense and/or synonymous changes)
 *
 * Same seed -> same file, always. Run `npm run generate:fasta` to (re)write the file and print the answer.
 */

/** Change this number and re-run `npm run generate:fasta` for a different puzzle (then update the answer in content/challenges.ts). */
export const OUTBREAK_SEED = 20260707

export type MutationEffect = 'synonymous' | 'missense' | 'nonsense'
export type IsolateKind = 'nonsense' | 'synonymous' | 'missense' | 'out_of_frame_stop' | 'mixed'

export interface Mutation {
  /** 0-based position in the ORF */
  pos: number
  from: string
  to: string
  effect: MutationEffect
  /** creates a new TAA/TAG/TGA in a frame other than the reading frame */
  oofStop: boolean
}

export interface Isolate {
  id: string
  kind: IsolateKind
  seq: string
  mutations: Mutation[]
}

export interface Outbreak {
  reference: string
  isolates: Isolate[]
  /** ID of the isolate with the premature in-frame stop - the challenge answer. */
  answerId: string
  /** The FASTA file contents (LF line endings). */
  fasta: string
}

const ORF_CODONS = 50 // ATG + 48 codons + stop = 150 nt
const STOPS = new Set(['TAA', 'TAG', 'TGA'])
const SENSE_CODONS = Object.keys(CODON_TABLE).filter((c) => CODON_TABLE[c] !== '*')

/** Tiny deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Rng = () => number
const pick = <T>(rng: Rng, list: T[]): T => list[Math.floor(rng() * list.length)]

function shuffle<T>(rng: Rng, list: T[]): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function makeReference(rng: Rng): string {
  let seq = 'ATG'
  for (let i = 0; i < ORF_CODONS - 2; i++) seq += pick(rng, SENSE_CODONS)
  return seq + pick(rng, [...STOPS])
}

function createsOutOfFrameStop(ref: string, mutated: string, pos: number): boolean {
  for (let j = pos - 2; j <= pos; j++) {
    if (j < 0 || j + 3 > ref.length || j % 3 === 0) continue // j % 3 === 0 is the real reading frame
    if (STOPS.has(mutated.slice(j, j + 3)) && !STOPS.has(ref.slice(j, j + 3))) return true
  }
  return false
}

/** Every single-base substitution that is allowed (the start codon and the final stop codon are left alone). */
function catalogue(ref: string): Mutation[] {
  const out: Mutation[] = []
  for (let pos = 3; pos < ref.length - 3; pos++) {
    const codonStart = pos - (pos % 3)
    const oldCodon = ref.slice(codonStart, codonStart + 3)
    for (const to of 'ACGT') {
      if (to === ref[pos]) continue
      const newCodon = oldCodon.slice(0, pos - codonStart) + to + oldCodon.slice(pos - codonStart + 1)
      const oldAa = CODON_TABLE[oldCodon]
      const newAa = CODON_TABLE[newCodon]
      const effect: MutationEffect = newAa === '*' ? 'nonsense' : newAa === oldAa ? 'synonymous' : 'missense'
      const mutated = ref.slice(0, pos) + to + ref.slice(pos + 1)
      out.push({ pos, from: ref[pos], to, effect, oofStop: createsOutOfFrameStop(ref, mutated, pos) })
    }
  }
  return out
}

const codonOf = (m: Mutation) => Math.floor(m.pos / 3)

function apply(ref: string, muts: Mutation[]): string {
  const s = ref.split('')
  for (const m of muts) s[m.pos] = m.to
  return s.join('')
}

/** One attempt at building the whole panel; returns null if this reference cannot supply every decoy. */
function attempt(rng: Rng): Omit<Outbreak, 'fasta'> | null {
  const reference = makeReference(rng)
  const refProteinLength = translateToStop(reference).protein.length
  if (refProteinLength !== ORF_CODONS - 1) return null // an internal stop snuck in: impossible by construction, but be safe

  const all = catalogue(reference)
  const synonymous = all.filter((m) => m.effect === 'synonymous')
  const missense = all.filter((m) => m.effect === 'missense' && !m.oofStop)
  const nonsense = all.filter((m) => m.effect === 'nonsense' && codonOf(m) >= 10 && codonOf(m) <= 40)
  const oofDecoys = synonymous.filter((m) => m.oofStop)
  if (nonsense.length === 0 || oofDecoys.length === 0 || missense.length < 6 || synonymous.length < 6) return null

  const kinds = shuffle<IsolateKind>(rng, [
    'nonsense', 'synonymous', 'missense', 'out_of_frame_stop', 'mixed', 'mixed', 'mixed', 'mixed',
  ])

  const isolates: Isolate[] = []
  for (let i = 0; i < kinds.length; i++) {
    const kind = kinds[i]
    const used = new Set<number>()
    const take = (list: Mutation[]): Mutation => {
      const m = pick(rng, list.filter((c) => !used.has(codonOf(c))))
      used.add(codonOf(m))
      return m
    }
    const muts: Mutation[] = []
    switch (kind) {
      case 'nonsense':
        muts.push(take(nonsense))
        if (rng() < 0.5) muts.push(take(synonymous))
        break
      case 'synonymous':
        for (let n = 1 + Math.floor(rng() * 3); n > 0; n--) muts.push(take(synonymous))
        break
      case 'missense':
        muts.push(take(missense))
        if (rng() < 0.5) muts.push(take(synonymous))
        break
      case 'out_of_frame_stop':
        muts.push(take(oofDecoys))
        if (rng() < 0.5) muts.push(take(synonymous))
        break
      case 'mixed':
        muts.push(take(missense))
        for (let n = Math.floor(rng() * 3); n > 0; n--) muts.push(take(rng() < 0.5 ? missense : synonymous))
        break
    }
    muts.sort((a, b) => a.pos - b.pos)
    isolates.push({ id: `ISO_${String(i + 1).padStart(2, '0')}`, kind, seq: apply(reference, muts), mutations: muts })
  }

  // sanity: unique sequences, 1-3 substitutions, and exactly one premature in-frame stop
  const seqs = new Set(isolates.map((i) => i.seq))
  if (seqs.size !== isolates.length || seqs.has(reference)) return null
  if (isolates.some((i) => i.mutations.length < 1 || i.mutations.length > 3)) return null
  const truncated = isolates.filter((i) => translateToStop(i.seq).protein.length < refProteinLength)
  if (truncated.length !== 1 || truncated[0].kind !== 'nonsense') return null

  return { reference, isolates, answerId: truncated[0].id }
}

function wrap(seq: string, width = 60): string {
  return (seq.match(new RegExp(`.{1,${width}}`, 'g')) ?? []).join('\n')
}

export function generateOutbreak(seed: number = OUTBREAK_SEED): Outbreak {
  const rng = mulberry32(seed)
  for (let tries = 0; tries < 1000; tries++) {
    const built = attempt(rng)
    if (!built) continue
    const fasta =
      [
        '>REF_lab7 reference gene',
        wrap(built.reference),
        ...built.isolates.flatMap((i) => [`>${i.id} patient isolate`, wrap(i.seq)]),
      ].join('\n') + '\n'
    return { ...built, fasta }
  }
  throw new Error('Could not build the outbreak panel - try a different OUTBREAK_SEED')
}
