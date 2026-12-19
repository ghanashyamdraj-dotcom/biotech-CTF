import { clearLoginLocks, requireAdmin } from '@/lib/server/auth'
import { assertSameOrigin, handle, json } from '@/lib/server/http'

/** If a whole class got locked out (they share one Wi-Fi IP), this lets them log in again straight away. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  await requireAdmin(req)
  await clearLoginLocks()
  return json({ ok: true })
})
