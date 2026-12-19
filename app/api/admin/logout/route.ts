import { assertSameOrigin, handle, json } from '@/lib/server/http'
import { ADMIN_COOKIE, clearedCookie } from '@/lib/server/session'

export const POST = handle(async (req) => {
  assertSameOrigin(req)
  return json({ ok: true }, { cookies: [clearedCookie(ADMIN_COOKIE, req)] })
})
