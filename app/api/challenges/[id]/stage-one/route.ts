import { requireTeam } from '@/lib/server/auth'
import { getChallenge } from '@/lib/server/content'
import { realDeps, submitStageOneFlow } from '@/lib/server/game'
import { ApiError, assertSameOrigin, handle, json, readJson } from '@/lib/server/http'
import { challengeForTeam } from '@/lib/server/variants'

type Ctx = { params: Promise<{ id: string }> }

/** Validate Stage 1 for the assigned variant; only a correct answer releases Stage 2 content. */
export const POST = handle(async (req, ctx: Ctx) => {
  assertSameOrigin(req)
  const { id } = await ctx.params
  const team = await requireTeam(req)
  const base = getChallenge(id)
  if (!base) throw new ApiError(404, 'not_found', 'No such challenge.')
  const challenge = await challengeForTeam(team.id, base)
  const body = await readJson<{ answer?: unknown }>(req, 2000)
  return json(await submitStageOneFlow(realDeps, challenge, body.answer))
})
