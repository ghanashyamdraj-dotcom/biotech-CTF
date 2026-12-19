import 'server-only'
import { createHash, timingSafeEqual } from 'node:crypto'
import { LOGIN_MAX_FAILS, LOGIN_WINDOW_SEC } from '@/config/rules'
import type { TeamRow } from '@/lib/types'
import { ApiError } from './http'
import { ADMIN_COOKIE, TEAM_COOKIE, readCookie, verifySession } from './session'
import { clearLoginFails, countLoginFails, findActiveTeamSession, getTeam, recordLoginFail } from './store'
import { requireEnv } from './env'

export interface TeamAuth {
  team: TeamRow
  sessionId: string
}

export async function requireTeamAuth(req: Request): Promise<TeamAuth> {
  const token = readCookie(req, TEAM_COOKIE)
  if (!token) throw new ApiError(401, 'unauthorized', 'Register your team to continue.')
  const session = await findActiveTeamSession(createHash('sha256').update(token).digest('hex'))
  if (!session) throw new ApiError(401, 'session_revoked', 'This browser session is no longer active. Contact the organizer for a session reset.')
  const team = await getTeam(session.team_id)
  if (!team) throw new ApiError(401, 'unauthorized', 'That team no longer exists. Please contact the organizer.')
  return { team, sessionId: session.session_id }
}

export async function requireTeam(req: Request): Promise<TeamRow> {
  return (await requireTeamAuth(req)).team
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
