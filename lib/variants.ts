import type { Challenge } from './types'

/**
 * Which version of each challenge a team gets. Pure functions - no database, no secrets.
 *
 * A challenge can have several versions (its own story/data/answers/hints, plus `variants`). Every team is given exactly one
 * version of EVERY challenge, fixed for the whole event: the choice depends only on the team's position in creation order
 * (0 = first team created) and the challenge's `order`, so refreshing, logging out or opening the page again can never change it.
 *
 *   version = (position mod n  +  step x order)  mod n          n = number of versions, step = 1 + (position div n) mod (n - 1)
 *
 * - Within each block of n teams (positions 0-4, 5-9, ...) every team gets a different version of every challenge: the
 *   "position mod n" part simply rotates through the versions.
 * - The per-challenge shift means a team does not get "version 3 of everything": its versions change from question to question,
 *   and different blocks are shifted differently.
 * - When n is a prime number (5 is), any two teams share the same version on at most 2 of 10 challenges, and the first
 *   n x (n - 1) = 20 teams all get different combinations (checked in tests/variants.test.ts). From the 21st team on,
 *   combinations start to repeat.
 */
export function variantCount(c: Pick<Challenge, 'variants'>): number {
  return 1 + (c.variants?.length ?? 0)
}

/** 0-based version index for the team at `teamIndex` (position in creation order, 0 = first). */
export function variantIndexFor(teamIndex: number, c: Pick<Challenge, 'order' | 'variants'>): number {
  const n = variantCount(c)
  if (n <= 1) return 0
  const t = Number.isFinite(teamIndex) ? Math.max(0, Math.floor(teamIndex)) : 0
  const step = 1 + (Math.floor(t / n) % (n - 1))
  return (((t % n) + step * c.order) % n + n) % n
}

/** The challenge as one flat object, using version `index` (0 = the challenge's own text). `variants` is dropped from the result. */
export function resolveVariant(c: Challenge, index: number): Challenge {
  const { variants, ...base } = c
  if (!variants?.length || index <= 0) return base
  const v = variants[Math.min(index, variants.length) - 1]
  return {
    ...base,
    story: v.story ?? base.story,
    data: v.data ?? base.data,
    image: v.image ?? base.image,
    answers: v.answers,
    stageOneAnswers: v.stageOneAnswers ?? base.stageOneAnswers,
    stageTwoData: v.stageTwoData ?? base.stageTwoData,
    tolerance: v.tolerance ?? base.tolerance,
    hints: v.hints,
  }
}

/** Every version of a challenge as flat challenges (a challenge without `variants` gives just itself). */
export function allVariants(c: Challenge): Challenge[] {
  return Array.from({ length: variantCount(c) }, (_, i) => resolveVariant(c, i))
}

/** The version the team at `teamIndex` is given. */
export function resolveForTeam(c: Challenge, teamIndex: number): Challenge {
  return resolveVariant(c, variantIndexFor(teamIndex, c))
}

/** Position of a team in creation order (0 = first). Unknown ids fall back to 0 rather than failing a request. */
export function teamIndexOf(orderedTeamIds: string[], teamId: string): number {
  const i = orderedTeamIds.indexOf(teamId)
  return i < 0 ? 0 : i
}
