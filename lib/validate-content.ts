import { parseNumber } from './answers'
import { asText } from './text'
import { HINT_COUNT } from '@/config/rules'
import type { Challenge } from './types'
import { allVariants } from './variants'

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

    if (c.image) {
      if (!c.image.startsWith('/')) err('`image` must be a public-root URL such as `/pedigrees/example.svg`.')
      else if (options.fileExists && !options.fileExists(c.image)) err(`image "${c.image}" was not found in public/.`)
    }
    if ((c.referenceTitle && !c.referenceContent) || (!c.referenceTitle && c.referenceContent)) {
      err('`referenceTitle` and `referenceContent` must be supplied together.')
    }
    if (Boolean(c.stageOneAnswers?.length) !== Boolean(c.stageTwoData?.trim())) {
      err('a gated challenge needs both `stageOneAnswers` and non-empty `stageTwoData`.')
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

    // ---- extra versions (`variants`): every one must be as complete as the challenge itself
    if (c.variants !== undefined) {
      if (!Array.isArray(c.variants)) err('`variants` must be a list.')
      else {
        c.variants.forEach((variant, vi) => {
          const vwhere = `version ${vi + 2}`
          const verr = (msg: string) => err(`${vwhere}: ${msg}`)
          const vwarn = (msg: string) => warn(`${vwhere}: ${msg}`)
          if (variant.story !== undefined && !asText(variant.story).trim()) verr('`story` is present but empty - remove it to reuse the challenge story.')
          if (variant.image !== undefined && (!variant.image.startsWith('/') || (options.fileExists && !options.fileExists(variant.image)))) verr('`image` must point to an existing file under public/.')
          if (c.stageOneAnswers?.length && (!variant.stageOneAnswers?.length || !variant.stageTwoData?.trim())) verr('this gated challenge needs its own `stageOneAnswers` and `stageTwoData` for every version.')
          if (variant.stageOneAnswers?.length !== undefined && !variant.stageTwoData?.trim()) verr('`stageOneAnswers` requires non-empty `stageTwoData`.')
          if (c.data !== undefined && (variant.data === undefined || !asText(variant.data).trim())) verr('the challenge has `data`, so every version needs its own `data`.')
          if (c.data === undefined && variant.data !== undefined && !asText(variant.data).trim()) verr('`data` is present but empty.')
          if (!Array.isArray(variant.answers) || variant.answers.length === 0 || variant.answers.some((a) => typeof a !== 'string' || !a.trim())) {
            verr('`answers` needs at least one non-empty answer.')
          } else if (c.match === 'number') {
            const bad = variant.answers.filter((a) => parseNumber(a) === null)
            if (bad.length) verr(`these answers are not numbers: ${bad.map((b) => `"${b}"`).join(', ')}.`)
          } else if (c.match === 'sequence' && variant.answers.some((a) => !/[a-z]/i.test(a))) {
            verr('a `sequence` answer must contain letters.')
          }
          if (!Array.isArray(variant.hints) || variant.hints.length !== HINT_COUNT || variant.hints.some((h) => typeof h !== 'string' || !h.trim())) {
            verr(`needs exactly ${HINT_COUNT} non-empty hints.`)
          } else if (Array.isArray(variant.answers) && variant.answers[0] && !variant.hints[HINT_COUNT - 1].toLowerCase().includes(String(variant.answers[0]).toLowerCase())) {
            vwarn('hint 3 is supposed to reveal the answer, but it does not contain the first answer.')
          }
        })
        // two versions with the same answer would let two teams share one solution
        const firsts = allVariants(c).map((x) => String(x.answers?.[0] ?? '').trim().toLowerCase())
        firsts.forEach((a, i) => {
          if (a && firsts.indexOf(a) !== i) warn(`versions ${firsts.indexOf(a) + 1} and ${i + 1} have the same first answer.`)
        })
      }
    }
  })

  return { errors, warnings }
}
