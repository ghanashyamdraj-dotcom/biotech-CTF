import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { challenges } from '@/content/challenges'
import { findPrematureStopIds, parseFasta, STOP_CODONS, translate, translateToStop } from '@/lib/bio'
import { generateOutbreak, OUTBREAK_SEED } from '@/lib/fasta'

const committed = fs.readFileSync(path.join(process.cwd(), 'public', 'files', 'outbreak_samples.fasta'), 'utf8')
const outbreak = generateOutbreak(OUTBREAK_SEED)
const hamming = (a: string, b: string) => [...a].filter((ch, i) => ch !== b[i]).length

describe('outbreak FASTA generator', () => {
  it('is deterministic for a seed', () => {
    expect(generateOutbreak(OUTBREAK_SEED)).toEqual(outbreak)
  })

  it('the committed public/files file is exactly what the generator produces', () => {
    expect(committed.replace(/\r\n/g, '\n')).toBe(outbreak.fasta)
  })

  it('has a reference gene and 8 isolates ISO_01..ISO_08', () => {
    const records = parseFasta(committed)
    expect(records.map((r) => r.id)).toEqual(['REF_lab7', ...Array.from({ length: 8 }, (_, i) => `ISO_0${i + 1}`)])
    expect(new Set(records.map((r) => r.seq.length)).size).toBe(1) // substitutions only
  })

  it('reference is a clean ~150 nt ORF: ATG ... stop, no internal stop', () => {
    const [ref] = parseFasta(committed)
    expect(ref.seq.length).toBe(150)
    expect(ref.seq.startsWith('ATG')).toBe(true)
    expect(STOP_CODONS).toContain(ref.seq.slice(-3))
    const protein = translate(ref.seq)
    expect(protein.indexOf('*')).toBe(protein.length - 1) // the only stop is the last codon
  })

  it('every isolate has 1-3 substitutions and differs from the reference', () => {
    const [ref, ...isolates] = parseFasta(committed)
    for (const iso of isolates) {
      const d = hamming(ref.seq, iso.seq)
      expect(d, iso.id).toBeGreaterThanOrEqual(1)
      expect(d, iso.id).toBeLessThanOrEqual(3)
    }
    expect(new Set(isolates.map((i) => i.seq)).size).toBe(8)
  })

  it('exactly one isolate has a premature in-frame stop - and it is the generator answer', () => {
    const ids = findPrematureStopIds(committed)
    expect(ids).toEqual([outbreak.answerId])
  })

  it("matches the answer in content/challenges.ts", () => {
    const c = challenges.find((x) => x.id === 'outbreak')!
    expect(c.answers[0]).toBe(outbreak.answerId)
  })

  it('contains the required decoys', () => {
    const [ref, ...isolates] = parseFasta(committed)
    const refLen = translateToStop(ref.seq).protein.length
    const refProtein = translateToStop(ref.seq).protein
    const kinds = Object.fromEntries(outbreak.isolates.map((i) => [i.id, i.kind]))
    const seqOf = (id: string) => isolates.find((i) => i.id === id)!.seq
    const ofKind = (k: string) => outbreak.isolates.filter((i) => i.kind === k).map((i) => i.id)

    // one synonymous-only isolate: DNA differs, protein identical
    expect(ofKind('synonymous')).toHaveLength(1)
    expect(translateToStop(seqOf(ofKind('synonymous')[0])).protein).toBe(refProtein)

    // a missense isolate: full length, one amino acid differs
    expect(ofKind('missense')).toHaveLength(1)
    const missense = translateToStop(seqOf(ofKind('missense')[0])).protein
    expect(missense.length).toBe(refLen)
    expect(missense).not.toBe(refProtein)

    // an out-of-frame stop isolate: a fresh TAA/TAG/TGA exists in another frame, but the real protein is intact
    expect(ofKind('out_of_frame_stop')).toHaveLength(1)
    const oof = seqOf(ofKind('out_of_frame_stop')[0])
    expect(translateToStop(oof).protein).toBe(refProtein)
    const freshOutOfFrame = [...oof].some(
      (_, j) => j % 3 !== 0 && STOP_CODONS.includes(oof.slice(j, j + 3)) && !STOP_CODONS.includes(ref.seq.slice(j, j + 3)),
    )
    expect(freshOutOfFrame).toBe(true)

    // the nonsense isolate really is the only one that stops early
    expect(kinds[outbreak.answerId]).toBe('nonsense')
    expect(translateToStop(seqOf(outbreak.answerId)).protein.length).toBeLessThan(refLen)
  })

  it('the FASTA never names the answer in a header', () => {
    expect(committed).not.toMatch(/nonsense|premature|stop|mutant|truncat/i)
  })
})
