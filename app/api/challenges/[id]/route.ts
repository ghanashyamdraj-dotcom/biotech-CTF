import { requireTeam } from '@/lib/server/auth'
import { ApiError, handle, json } from '@/lib/server/http'
import { buildChallengeDetail, loadSnapshot } from '@/lib/server/views'

type Ctx = { params: Promise<{ id: string }> }

/** One challenge: story/data only while the event is live, and only the hints this team has unlocked. */
export const GET = handle(async (req, ctx: Ctx) => {
  const { id } = await ctx.params
  const team = await requireTeam(req)
  const snap = await loadSnapshot()
  const detail = await buildChallengeDetail(team, id, snap)
  if (!detail) throw new ApiError(404, 'not_found', 'No such challenge.')
  return json(detail)
})
