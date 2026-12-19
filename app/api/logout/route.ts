import { assertSameOrigin, handle, json } from '@/lib/server/http'
import { createHash } from 'node:crypto'
import { TEAM_COOKIE, clearedCookie } from '@/lib/server/session'
import { findActiveTeamSession, revokeTeamSession } from '@/lib/server/store'

export const POST = handle(async (req) => {
  assertSameOrigin(req)
  const token = req.headers.get('cookie')?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${TEAM_COOKIE}=`))?.slice(TEAM_COOKIE.length + 1)
  if (token) {
    const session = await findActiveTeamSession(createHash('sha256').update(decodeURIComponent(token)).digest('hex'))
    if (session) await revokeTeamSession(session.team_id, 'logout')
  }
  return json({ ok: true }, { cookies: [clearedCookie(TEAM_COOKIE, req)] })
})
