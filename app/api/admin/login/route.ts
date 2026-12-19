import { adminPasswordMatches, assertLoginAllowed, recordFailedLogin } from '@/lib/server/auth'
import { ApiError, assertSameOrigin, clientIp, handle, json, readJson } from '@/lib/server/http'
import { ADMIN_COOKIE, sessionCookie, signSession } from '@/lib/server/session'

/** Organizer login: ADMIN_PASSWORD (an environment variable) -> a separate signed cookie. Stricter rate limit than teams. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  const ip = clientIp(req)
  await assertLoginAllowed(ip, 'admin')
  const body = await readJson<{ password?: unknown }>(req, 600)
  if (typeof body.password !== 'string' || !body.password || body.password.length > 200) {
    throw new ApiError(400, 'bad_request', 'Enter the organizer password.')
  }
  if (!adminPasswordMatches(body.password)) {
    await recordFailedLogin(ip, 'admin')
    throw new ApiError(401, 'invalid_password', 'Wrong organizer password.')
  }
  const token = await signSession('admin', 'admin')
  return json({ ok: true }, { cookies: [sessionCookie(ADMIN_COOKIE, token, req)] })
})
