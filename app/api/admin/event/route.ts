import { requireAdmin } from '@/lib/server/auth'
import { applyEventAction } from '@/lib/server/event'
import { assertSameOrigin, handle, json, readJson } from '@/lib/server/http'

/** Start / pause / resume / end / reopen, and change the duration or freeze window. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  await requireAdmin(req)
  const ev = await applyEventAction(await readJson(req, 2000))
  return json({ ok: true, status: ev.status })
})
