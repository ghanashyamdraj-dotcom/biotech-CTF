import { requireAdmin } from '@/lib/server/auth'
import { ApiError, assertSameOrigin, handle, json, readJson } from '@/lib/server/http'
import { getEvent, getTeam, insertAdjustment } from '@/lib/server/store'
import { computeTimer, elapsedSec } from '@/lib/timer'

/** Manual point correction. The reason is required and is kept as the audit trail (shown in the admin feed). */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  await requireAdmin(req)
  const body = await readJson<{ teamId?: unknown; delta?: unknown; reason?: unknown }>(req, 2000)

  if (typeof body.teamId !== 'string') throw new ApiError(400, 'bad_request', 'Choose a team.')
  const delta = body.delta
  if (typeof delta !== 'number' || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 5000) {
    throw new ApiError(400, 'bad_request', 'Points must be a whole number other than 0 (between -5000 and 5000).')
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (reason.length < 3 || reason.length > 300) throw new ApiError(400, 'bad_request', 'Give a reason (3-300 characters).')
  const team = await getTeam(body.teamId)
  if (!team) throw new ApiError(404, 'not_found', 'No such team.')

  const timer = computeTimer(await getEvent(), Date.now())
  await insertAdjustment({ team_id: team.id, delta, reason, elapsed_sec: elapsedSec(timer) })
  return json({ ok: true })
})
