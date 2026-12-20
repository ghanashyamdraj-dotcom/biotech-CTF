import 'server-only'
import { resolveForTeam, teamIndexOf } from '@/lib/variants'
import type { Challenge } from '@/lib/types'
import * as store from './store'

/**
 * The version of `base` this team is given (see lib/variants.ts). A challenge with a single version needs no database read.
 * The result is a flat challenge, so everything downstream (answer check, hints, public payload) works exactly as before.
 */
export async function challengeForTeam(teamId: string, base: Challenge): Promise<Challenge> {
  if (!base.variants?.length) return base
  return resolveForTeam(base, teamIndexOf(await store.listTeamIdsInOrder(), teamId))
}
