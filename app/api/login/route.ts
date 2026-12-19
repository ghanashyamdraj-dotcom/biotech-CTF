import { normalizeCode } from '@/lib/codes'
import { assertLoginAllowed, recordFailedLogin } from '@/lib/server/auth'
import { ApiError, assertSameOrigin, clientIp, handle, json, readJson } from '@/lib/server/http'
import { TEAM_COOKIE, sessionCookie, signSession } from '@/lib/server/session'
import { findTeamByCode } from '@/lib/server/store'

/** Team login: a pre-generated code, no passwords. Failed attempts are rate-limited per IP. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  const ip = clientIp(req)
  await assertLoginAllowed(ip, 'team')

  const body = await readJson<{ code?: unknown }>(req, 1000)
  if (typeof body.code !== 'string' || !body.code.trim() || body.code.length > 64) {
    throw new ApiError(400, 'bad_request', 'Enter your team code.')
  }
  const team = await findTeamByCode(normalizeCode(body.code))
  if (!team) {
    await recordFailedLogin(ip, 'team')
    throw new ApiError(401, 'invalid_code', 'That team code was not recognised. Check it and try again.')
  }
  const token = await signSession('team', team.id)
  return json({ ok: true, team: { name: team.name } }, { cookies: [sessionCookie(TEAM_COOKIE, token, req)] })
})
