import type { Challenge } from './types'
import { allVariants, variantCount, variantIndexFor } from './variants'

/**
 * The organizer's key: which version of each challenge each team gets, and what every version accepts.
 * Pure text building - used by `npm run variants` (scripts/variant-key.ts) and covered by the tests.
 */

/** Teams are numbered 1, 2, 3 ... in the order they were created. */
export function versionsForTeam(position: number, challenges: Challenge[]): number[] {
  return [...challenges].sort((a, b) => a.order - b.order).map((c) => variantIndexFor(position, c) + 1)
}

export function formatAnswerKey(challenges: Challenge[]): string {
  const out = ['ANSWER KEY - the flag each version accepts', '']
  for (const c of [...challenges].sort((a, b) => a.order - b.order)) {
    out.push(`Q${c.order}  ${c.title}  (${c.points} pts, ${variantCount(c)} versions)`)
    allVariants(c).forEach((v, i) => out.push(`    version ${i + 1}   ${v.answers[0]}`))
    out.push('')
  }
  return out.join('\n')
}

export function formatAssignment(challenges: Challenge[], teamNames: string[]): string {
  const sorted = [...challenges].sort((a, b) => a.order - b.order)
  const nameWidth = Math.max(4, ...teamNames.map((n) => n.length))
  const out = [
    'WHO GETS WHICH VERSION - one row per team, in the order the teams were created',
    '',
    `${'#'.padStart(3)}  ${'team'.padEnd(nameWidth)}  ${sorted.map((c) => `Q${c.order}`.padStart(4)).join('')}`,
  ]
  teamNames.forEach((name, i) => out.push(`${String(i + 1).padStart(3)}  ${name.padEnd(nameWidth)}  ${versionsForTeam(i, sorted).map((v) => String(v).padStart(4)).join('')}`))
  out.push('', 'Each team has exactly one version of every question. Teams numbered 1-5, 6-10, 11-15 ... never share a version of the same question.')
  return out.join('\n')
}

/** Every team's own answer sheet - handy for settling "my answer should have been accepted" on the spot. */
export function formatSheets(challenges: Challenge[], teamNames: string[]): string {
  const sorted = [...challenges].sort((a, b) => a.order - b.order)
  const out = ['ANSWER SHEETS - what each team has to submit', '']
  teamNames.forEach((name, i) => {
    out.push(`#${i + 1}  ${name}`)
    sorted.forEach((c, k) => {
      const v = versionsForTeam(i, sorted)[k]
      out.push(`    Q${String(c.order).padEnd(2)} v${v}  ${allVariants(c)[v - 1].answers[0]}`)
    })
    out.push('')
  })
  return out.join('\n')
}
