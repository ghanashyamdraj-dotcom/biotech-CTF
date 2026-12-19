import { requireAdmin } from '@/lib/server/auth'
import { ApiError, assertSameOrigin, handle, json, readJson } from '@/lib/server/http'
import { rpcResetEvent } from '@/lib/server/store'

/** Dry-run cleanup: wipes solves, hints, submissions, focus events and adjustments. Keeps the teams. Needs a typed confirmation. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  await requireAdmin(req)
  const body = await readJson<{ confirm?: unknown }>(req, 200)
  if (body.confirm !== 'RESET') throw new ApiError(400, 'bad_request', 'Type RESET to confirm.')
  await rpcResetEvent()
  return json({ ok: true })
})
