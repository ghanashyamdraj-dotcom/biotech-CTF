import 'server-only'
import { createHash } from 'node:crypto'
import { cookies } from 'next/headers'
import { ADMIN_COOKIE, TEAM_COOKIE, verifySession } from './session'
import { findActiveTeamSession } from './store'

/** Cookie checks for server-rendered pages (API routes read the cookie from the Request instead). */
export async function currentTeamId(): Promise<string | null> {
  const jar = await cookies()
  const token = jar.get(TEAM_COOKIE)?.value
  if (!token) return null
  return (await findActiveTeamSession(createHash('sha256').update(token).digest('hex')))?.team_id ?? null
}

export async function isAdminSession(): Promise<boolean> {
  const jar = await cookies()
  return (await verifySession('admin', jar.get(ADMIN_COOKIE)?.value)) !== null
}
