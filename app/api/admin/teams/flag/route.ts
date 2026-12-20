import { requireAdmin } from '@/lib/server/auth'
import { ApiError, assertSameOrigin, handle, json, readJson } from '@/lib/server/http'
import { clearTeamEmergencyFlag } from '@/lib/server/store'

export const POST = handle(async (req) => {
  assertSameOrigin(req)
  await requireAdmin(req)
  const body = await readJson<{ id?: unknown }>(req, 300)
  if (typeof body.id !== 'string') throw new ApiError(400, 'bad_request', 'Missing team id.')
  await clearTeamEmergencyFlag(body.id)
  return json({ ok: true })
})
