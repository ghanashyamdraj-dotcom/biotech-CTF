/**
 * Plain-English check of content/challenges.ts. Run it after every edit:
 *
 *   npm run check:content
 *
 * It catches typos (missing hints, duplicate ids, bad numbers, missing files). To also re-compute every
 * answer from the puzzle data, run `npm test`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { challenges } from '../content/challenges'
import { validateChallenges } from '../lib/validate-content'

const publicDir = path.join(process.cwd(), 'public')
const { errors, warnings } = validateChallenges(challenges, {
  fileExists: (url) => fs.existsSync(path.join(publicDir, url)),
})

const total = challenges.reduce((sum, c) => sum + c.points, 0)
console.log(`\n${challenges.length} challenges, ${total} base points\n`)
for (const c of [...challenges].sort((a, b) => a.order - b.order)) {
  console.log(`  ${String(c.order).padStart(2)}. ${c.title.padEnd(26)} ${c.difficulty.padEnd(7)} ${String(c.points).padStart(4)} pts  ${c.match.padEnd(8)} versions: ${1 + (c.variants?.length ?? 0)}  answers (v1): ${c.answers.length}`)
}

if (warnings.length) {
  console.log('\nWarnings (not fatal):')
  for (const w of warnings) console.log(`  - ${w}`)
}
if (errors.length) {
  console.error('\nProblems to fix:')
  for (const e of errors) console.error(`  x ${e}`)
  process.exit(1)
}
console.log('\nContent looks good. Now run: npm test\n')
