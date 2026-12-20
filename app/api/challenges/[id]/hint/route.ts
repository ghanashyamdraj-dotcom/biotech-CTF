import { requireTeam } from '@/lib/server/auth'
import { getChallenge } from '@/lib/server/content'
import { realDeps, unlockHintFlow } from '@/lib/server/game'
import { ApiError, assertSameOrigin, handle, json, readJson } from '@/lib/server/http'
import { challengeForTeam } from '@/lib/server/variants'

type Ctx = { params: Promise<{ id: string }> }

/** Records the unlock first, then returns the hint text. Hints can only be unlocked one level at a time. */
export const POST = handle(async (req, ctx: Ctx) => {
  assertSameOrigin(req)
  const { id } = await ctx.params
  const team = await requireTeam(req)
  const base = getChallenge(id)
  if (!base) throw new ApiError(404, 'not_found', 'No such challenge.')
  const challenge = await challengeForTeam(team.id, base) // the version this team was given
  const body = await readJson<{ level?: unknown }>(req, 200)
  return json(await unlockHintFlow(realDeps, team.id, challenge, body.level))
})
