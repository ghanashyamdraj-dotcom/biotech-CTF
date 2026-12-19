import 'server-only'

/** Small helpers shared by every API route. */

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message)
  }
}

interface JsonInit {
  status?: number
  cookies?: string[]
  headers?: Record<string, string>
}

export function json(data: unknown, init: JsonInit = {}): Response {
  const headers = new Headers({ 'Cache-Control': 'no-store', ...init.headers })
  for (const cookie of init.cookies ?? []) headers.append('Set-Cookie', cookie)
  return Response.json(data, { status: init.status ?? 200, headers })
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>

/** Wraps a route so an ApiError becomes a clean JSON error and anything unexpected becomes a generic 500 (no internals leak). */
export function handle<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx)
    } catch (e) {
      if (e instanceof ApiError) {
        const retry = typeof e.extra.retryAfterMs === 'number' ? { 'Retry-After': String(Math.ceil(e.extra.retryAfterMs / 1000)) } : undefined
        return json({ error: { code: e.code, message: e.message, ...e.extra } }, { status: e.status, headers: retry })
      }
      console.error('[api error]', req.method, new URL(req.url).pathname, e)
      // While developing, say what is wrong (e.g. a missing environment variable). In production never reveal internals.
      const detail = process.env.NODE_ENV !== 'production' && e instanceof Error ? ` (${e.message})` : ''
      return json({ error: { code: 'server_error', message: `Something went wrong on the server. Please try again.${detail}` } }, { status: 500 })
    }
  }
}

export async function readJson<T = Record<string, unknown>>(req: Request, maxChars = 20_000): Promise<T> {
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) {
    throw new ApiError(415, 'bad_request', 'Expected a JSON request.')
  }
  let text: string
  try {
    text = await req.text()
  } catch {
    throw new ApiError(400, 'bad_request', 'Could not read the request.')
  }
  if (text.length > maxChars) throw new ApiError(413, 'too_large', 'That request is too large.')
  try {
    const value: unknown = JSON.parse(text)
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object')
    return value as T
  } catch {
    throw new ApiError(400, 'bad_request', 'The request was not valid JSON.')
  }
}

/**
 * CSRF guard for every state-changing request: if the browser says where the request came from,
 * it must be this very site. (Cookies are also SameSite=Lax and every POST must be JSON.)
 */
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get('origin')
  if (origin) {
    let originHost: string
    try {
      originHost = new URL(origin).host
    } catch {
      throw new ApiError(403, 'forbidden', 'Cross-site request blocked.')
    }
    const host = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? new URL(req.url).host).split(',')[0].trim()
    if (originHost !== host) throw new ApiError(403, 'forbidden', 'Cross-site request blocked.')
  } else if (req.headers.get('sec-fetch-site') === 'cross-site') {
    throw new ApiError(403, 'forbidden', 'Cross-site request blocked.')
  }
}

/** Best guess at the caller's IP. On Vercel the platform sets these headers itself, so they cannot be spoofed. */
export function clientIp(req: Request): string {
  const raw =
    req.headers.get('x-vercel-forwarded-for') ??
    req.headers.get('x-real-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0] ??
    'unknown'
  return raw.trim().slice(0, 64) || 'unknown'
}
