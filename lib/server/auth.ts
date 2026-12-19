import 'server-only'
import { createHash, timingSafeEqual } from 'node:crypto'
import { LOGIN_MAX_FAILS, LOGIN_WINDOW_SEC } from '@/config/rules'
import type { TeamRow } from '@/lib/types'
import { ApiError } from './http'
import { ADMIN_COOKIE, TEAM_COOKIE, readCookie, verifySession } from './session'
import { clearLoginFails, countLoginFails, getTeam, recordLoginFail } from './store'
import { requireEnv } from './env'

export async function requireTeam(req: Request): Promise<TeamRow> {
  const id = await verifySession('team', readCookie(req, TEAM_COOKIE))
  if (!id) throw new ApiError(401, 'unauthorized', 'Please log in with your team code.')
  const team = await getTeam(id)
  if (!team) throw new ApiError(401, 'unauthorized', 'That team no longer exists. Please log in again.')
  return team
}

export async function requireAdmin(req: Request): Promise<void> {
  if ((await verifySession('admin', readCookie(req, ADMIN_COOKIE))) === null) {
    throw new ApiError(401, 'unauthorized', 'Organizer login required.')
  }
}

/** Constant-time password check (hashes first so the lengths always match). */
export function adminPasswordMatches(attempt: string): boolean {
  const sha = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(sha(attempt), sha(requireEnv('ADMIN_PASSWORD')))
}

// ---- login rate limit: failed attempts per IP, stored in the database so it holds across serverless instances ----

type LoginKind = 'team' | 'admin'

export async function assertLoginAllowed(ip: string, kind: LoginKind): Promise<void> {
  const max = kind === 'admin' ? Math.min(10, LOGIN_MAX_FAILS) : LOGIN_MAX_FAILS
  const since = new Date(Date.now() - LOGIN_WINDOW_SEC * 1000).toISOString()
  if ((await countLoginFails(ip, kind, since)) >= max) {
    throw new ApiError(
      429,
      'rate_limited',
      `Too many failed attempts from this network. Wait ${Math.ceil(LOGIN_WINDOW_SEC / 60)} minutes, or ask the organizer to clear the lock.`,
      { retryAfterMs: LOGIN_WINDOW_SEC * 1000 },
    )
  }
}

export async function recordFailedLogin(ip: string, kind: LoginKind): Promise<void> {
  await recordLoginFail(ip, kind)
}

export async function clearLoginLocks(): Promise<void> {
  await clearLoginFails()
}
