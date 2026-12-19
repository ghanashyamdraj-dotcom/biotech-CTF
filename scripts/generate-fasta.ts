/**
 * Writes public/files/outbreak_samples.fasta and prints the answer for "The Outbreak Sequencer".
 *
 *   npm run generate:fasta
 *
 * The file is committed to the repo, so you only need to run this if you change OUTBREAK_SEED in lib/fasta.ts.
 */
import fs from 'node:fs'
import path from 'node:path'
import { generateOutbreak, OUTBREAK_SEED } from '../lib/fasta'
import { translateToStop } from '../lib/bio'

const outbreak = generateOutbreak(OUTBREAK_SEED)
const target = path.join(process.cwd(), 'public', 'files', 'outbreak_samples.fasta')
fs.mkdirSync(path.dirname(target), { recursive: true })
fs.writeFileSync(target, outbreak.fasta, 'utf8')

const refLen = translateToStop(outbreak.reference).protein.length
console.log(`Seed ${OUTBREAK_SEED} -> wrote ${path.relative(process.cwd(), target)}\n`)
console.log(`Reference protein length: ${refLen} aa\n`)
console.log('Isolate  Role                 Protein  Substitutions (ORF position, 1-based)')
for (const iso of outbreak.isolates) {
  const len = translateToStop(iso.seq).protein.length
  const subs = iso.mutations
    .map((m) => `${m.from}${m.pos + 1}${m.to} (${m.effect}${m.oofStop ? ', out-of-frame stop' : ''})`)
    .join('; ')
  console.log(`${iso.id}   ${iso.kind.padEnd(20)} ${String(len).padStart(3)} aa  ${subs}`)
}
console.log(`\nANSWER: ${outbreak.answerId}`)
console.log(`Make sure the challenge "answers" in content/challenges.ts starts with '${outbreak.answerId}'.`)
