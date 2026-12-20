import 'server-only'
import { MAX_WRONG_ATTEMPTS } from '@/config/rules'
import { formatHint } from './answers'
import { asText } from './text'
import type { Challenge, PublicCard, PublicDetail } from './types'

/**
 * What a browser is allowed to see about a challenge.
 *
 * Every field is copied by hand on purpose: if someone adds a new field (say `solution`) to the
 * Challenge type later, it can NOT leak by accident. `answers`, `hints`, `tolerance` never appear here.
 * Hint texts are only ever sent through the hint API, after the unlock is recorded.
 */
export function toCard(c: Challenge): PublicCard {
  return {
    id: c.id,
    order: c.order,
    title: c.title,
    domain: c.domain,
    difficulty: c.difficulty,
    points: c.points,
  }
}

export function toDetail(c: Challenge): PublicDetail {
  return {
    ...toCard(c),
    story: asText(c.story),
    data: c.data === undefined ? null : asText(c.data),
    image: c.image ?? null,
    referenceTitle: c.referenceTitle ?? null,
    referenceContent: c.referenceContent ?? null,
    hasStageTwo: Boolean(c.stageOneAnswers?.length && c.stageTwoData),
    files: [...(c.files ?? [])],
    match: c.match,
    formatHint: formatHint(c),
    maxWrongAttempts: c.maxWrongAttempts ?? MAX_WRONG_ATTEMPTS,
  }
}
