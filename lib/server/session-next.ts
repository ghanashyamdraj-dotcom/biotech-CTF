import 'server-only'
import { cookies } from 'next/headers'
import { ADMIN_COOKIE, TEAM_COOKIE, verifySession } from './session'

/** Cookie checks for server-rendered pages (API routes read the cookie from the Request instead). */
export async function currentTeamId(): Promise<string | null> {
  const jar = await cookies()
  return verifySession('team', jar.get(TEAM_COOKIE)?.value)
}

export async function isAdminSession(): Promise<boolean> {
  const jar = await cookies()
  return (await verifySession('admin', jar.get(ADMIN_COOKIE)?.value)) !== null
}
