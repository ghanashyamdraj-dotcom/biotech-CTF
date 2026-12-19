import 'server-only'
import { SignJWT, jwtVerify } from 'jose'
import { SESSION_HOURS } from '@/config/rules'
import { sessionKey } from './env'

/**
 * Login sessions are signed (HS256) JWTs in httpOnly cookies. The team cookie carries only the team id;
 * the admin cookie is a separate token issued after the organizer password is entered.
 */
export const TEAM_COOKIE = 'bctf_team'
export const ADMIN_COOKIE = 'bctf_admin'

type Kind = 'team' | 'admin'

export async function signSession(kind: Kind, subject: string): Promise<string> {
  return new SignJWT({ typ: kind })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(sessionKey())
}

/** Returns the subject (team id / "admin") of a valid token of this kind, otherwise null. */
export async function verifySession(kind: Kind, token: string | null | undefined): Promise<string | null> {
  if (!token) return null
  const key = sessionKey() // a missing/short secret is a server mistake: let it throw instead of "logging everyone out"
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] })
    return payload.typ === kind && typeof payload.sub === 'string' ? payload.sub : null
  } catch {
    return null
  }
}

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get('cookie')
  if (!header) return null
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i < 0 || part.slice(0, i).trim() !== name) continue
    try {
      return decodeURIComponent(part.slice(i + 1).trim())
    } catch {
      return null
    }
  }
  return null
}

function isHttps(req: Request): boolean {
  return req.headers.get('x-forwarded-proto')?.split(',')[0].trim() === 'https' || new URL(req.url).protocol === 'https:'
}

export function sessionCookie(name: string, token: string, req: Request): string {
  return `${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}${isHttps(req) ? '; Secure' : ''}`
}

export function clearedCookie(name: string, req: Request): string {
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps(req) ? '; Secure' : ''}`
}
