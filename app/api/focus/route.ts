import { requireTeam } from '@/lib/server/auth'
import { ApiError, assertSameOrigin, handle, json, readJson } from '@/lib/server/http'
import { getEvent, insertFocus } from '@/lib/server/store'
import { computeTimer } from '@/lib/timer'

/**
 * Soft signal for invigilators: the page reports when the tab is hidden or the window loses focus.
 * It is only logged while the clock is running, and it never changes a score.
 */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  const team = await requireTeam(req)
  const body = await readJson<{ type?: unknown }>(req, 200)
  if (body.type !== 'blur' && body.type !== 'hidden') throw new ApiError(400, 'bad_request', 'Unknown event type.')
  if (computeTimer(await getEvent(), Date.now()).phase !== 'running') return json({ ok: true, recorded: false })
  await insertFocus(team.id, body.type)
  return json({ ok: true, recorded: true })
})
