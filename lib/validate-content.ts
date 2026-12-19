import { parseNumber } from './answers'
import { asText } from './text'
import { HINT_COUNT } from '@/config/rules'
import type { Challenge } from './types'

export interface ContentReport {
  errors: string[]
  warnings: string[]
}

const MATCH_MODES = ['text', 'sequence', 'number', 'exact']
const DIFFICULTIES = ['Easy', 'Medium', 'Hard']

/**
 * Sanity-checks content/challenges.ts and explains problems in plain words.
 * Used by `npm run check:content` and by the test-suite.
 */
export function validateChallenges(
  list: Challenge[],
  options: { fileExists?: (url: string) => boolean } = {},
): ContentReport {
  const errors: string[] = []
  const warnings: string[] = []

  if (!Array.isArray(list) || list.length === 0) {
    return { errors: ['content/challenges.ts must export a non-empty list called `challenges`.'], warnings }
  }

  const ids = new Set<string>()
  const orders = new Set<number>()

  list.forEach((c, i) => {
    const where = `Challenge #${i + 1} ("${c?.id ?? '?'}")`
    const err = (msg: string) => errors.push(`${where}: ${msg}`)
    const warn = (msg: string) => warnings.push(`${where}: ${msg}`)

    if (typeof c.id !== 'string' || !/^[a-z0-9_-]+$/i.test(c.id)) err('`id` must be letters, digits, - or _ only (no spaces).')
    else if (ids.has(c.id)) err(`duplicate id "${c.id}".`)
    else ids.add(c.id)

    if (!Number.isInteger(c.order) || c.order < 1) err('`order` must be a whole number, 1 or more.')
    else if (orders.has(c.order)) err(`duplicate order ${c.order}.`)
    else orders.add(c.order)

    if (!c.title?.trim()) err('`title` is empty.')
    if (!c.domain?.trim()) err('`domain` is empty.')
    if (!DIFFICULTIES.includes(c.difficulty)) err('`difficulty` must be "Easy", "Medium" or "Hard".')
    if (!Number.isInteger(c.points) || c.points <= 0) err('`points` must be a positive whole number.')
    if (!asText(c.story ?? '').trim()) err('`story` is empty.')
    if (c.data !== undefined && !asText(c.data).trim()) err('`data` is present but empty - remove it or fill it in.')

    if (!MATCH_MODES.includes(c.match)) err('`match` must be "text", "sequence", "number" or "exact".')

    if (!Array.isArray(c.answers) || c.answers.length === 0 || c.answers.some((a) => typeof a !== 'string' || !a.trim())) {
      err('`answers` needs at least one non-empty answer (the correct one first, then accepted aliases).')
    } else if (c.match === 'number') {
      const bad = c.answers.filter((a) => parseNumber(a) === null)
      if (bad.length) err(`these answers are not numbers: ${bad.map((b) => `"${b}"`).join(', ')}.`)
      if (!c.tolerance) warn('number answer with no `tolerance`: only the exact value will be accepted.')
    } else if (c.match === 'sequence' && c.answers.some((a) => !/[a-z]/i.test(a))) {
      err('a `sequence` answer must contain letters.')
    }

    if (c.tolerance) {
      const { abs, rel } = c.tolerance
      if (c.match !== 'number') warn('`tolerance` is only used by `number` challenges.')
      if (abs !== undefined && !(abs >= 0)) err('`tolerance.abs` must be 0 or more.')
      if (rel !== undefined && !(rel >= 0)) err('`tolerance.rel` must be 0 or more (0.01 means 1%).')
    }

    if (!Array.isArray(c.hints) || c.hints.length !== HINT_COUNT || c.hints.some((h) => typeof h !== 'string' || !h.trim())) {
      err(`needs exactly ${HINT_COUNT} non-empty hints.`)
    } else if (Array.isArray(c.answers) && c.answers[0]) {
      const reveal = c.hints[HINT_COUNT - 1].toLowerCase()
      if (!reveal.includes(String(c.answers[0]).toLowerCase())) {
        warn('hint 3 is supposed to reveal the answer, but it does not contain the first answer.')
      }
    }

    if (c.files) {
      for (const f of c.files) {
        if (!f.startsWith('/files/')) err(`file "${f}" must start with /files/ (put the file in public/files/).`)
        else if (options.fileExists && !options.fileExists(f)) err(`file "${f}" was not found in public/files/.`)
      }
    }

    if (c.maxWrongAttempts !== undefined && (!Number.isInteger(c.maxWrongAttempts) || c.maxWrongAttempts < 1)) {
      err('`maxWrongAttempts` must be a whole number, 1 or more.')
    }
  })

  return { errors, warnings }
}
