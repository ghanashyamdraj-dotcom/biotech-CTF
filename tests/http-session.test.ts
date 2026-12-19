import { SignJWT } from 'jose'
import { beforeAll, describe, expect, it } from 'vitest'
import { ApiError, assertSameOrigin, clientIp, readJson } from '@/lib/server/http'
import { clearedCookie, readCookie, sessionCookie, signSession, verifySession } from '@/lib/server/session'

const SECRET = 'a-test-secret-that-is-at-least-32-characters-long'
beforeAll(() => {
  process.env.SESSION_SECRET = SECRET
})

const req = (headers: Record<string, string> = {}, url = 'http://localhost:3000/api/x') => new Request(url, { headers })

describe('sessions', () => {
  it('round-trips a team token', async () => {
    const token = await signSession('team', 'team-uuid')
    expect(await verifySession('team', token)).toBe('team-uuid')
  })

  it('a team token is useless as an admin token, and vice versa', async () => {
    const team = await signSession('team', 'team-uuid')
    const admin = await signSession('admin', 'admin')
    expect(await verifySession('admin', team)).toBeNull()
    expect(await verifySession('team', admin)).toBeNull()
  })

  it('rejects tampered, foreign, expired, unsigned and empty tokens', async () => {
    const token = await signSession('team', 'team-uuid')
    const [h, p, s] = token.split('.')
    expect(await verifySession('team', `${h}.${p}.${s.slice(0, -2)}xx`)).toBeNull() // bad signature
    const forgedPayload = Buffer.from(JSON.stringify({ typ: 'team', sub: 'someone-else' })).toString('base64url')
    expect(await verifySession('team', `${h}.${forgedPayload}.${s}`)).toBeNull() // payload swapped, signature kept
    const other = await new SignJWT({ typ: 'team' }).setProtectedHeader({ alg: 'HS256' }).setSubject('x').setExpirationTime('1h').sign(new TextEncoder().encode('another-secret-another-secret-another-secret'))
    expect(await verifySession('team', other)).toBeNull() // signed with a different secret
    const expired = await new SignJWT({ typ: 'team' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('x')
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(SECRET))
    expect(await verifySession('team', expired)).toBeNull()
    const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from('{"typ":"admin","sub":"admin"}').toString('base64url')}.`
    expect(await verifySession('admin', none)).toBeNull() // alg=none attack
    expect(await verifySession('team', '')).toBeNull()
    expect(await verifySession('team', null)).toBeNull()
    expect(await verifySession('team', undefined)).toBeNull()
  })

  it('refuses to work with a weak or missing secret', async () => {
    process.env.SESSION_SECRET = 'short'
    await expect(signSession('team', 'x')).rejects.toThrow(/at least 32/)
    delete process.env.SESSION_SECRET
    await expect(signSession('team', 'x')).rejects.toThrow(/SESSION_SECRET/)
    process.env.SESSION_SECRET = SECRET
  })
})

describe('cookies', () => {
  it('reads one cookie out of many and survives garbage', () => {
    const r = req({ cookie: 'a=1; bctf_team=abc.def.ghi; b=2' })
    expect(readCookie(r, 'bctf_team')).toBe('abc.def.ghi')
    expect(readCookie(r, 'missing')).toBeNull()
    expect(readCookie(req(), 'bctf_team')).toBeNull()
    expect(readCookie(req({ cookie: 'bctf_team=%E0%A4%A' }), 'bctf_team')).toBeNull() // malformed percent-encoding
  })

  it('sets httpOnly, SameSite=Lax, and Secure only on https', () => {
    const http = sessionCookie('bctf_team', 'tok', req())
    expect(http).toMatch(/^bctf_team=tok; Path=\/; HttpOnly; SameSite=Lax; Max-Age=43200$/)
    expect(sessionCookie('bctf_team', 'tok', req({}, 'https://ctf.example.com/api/login'))).toMatch(/; Secure$/)
    expect(sessionCookie('bctf_team', 'tok', req({ 'x-forwarded-proto': 'https' }))).toMatch(/; Secure$/)
    expect(clearedCookie('bctf_team', req())).toMatch(/Max-Age=0/)
  })
})

describe('http helpers', () => {
  const post = (headers: Record<string, string>) => new Request('http://localhost:3000/api/x', { method: 'POST', headers })

  it('same-origin check', () => {
    expect(() => assertSameOrigin(post({ origin: 'http://localhost:3000' }))).not.toThrow()
    expect(() => assertSameOrigin(post({}))).not.toThrow() // curl / server-to-server: no browser to protect
    expect(() => assertSameOrigin(post({ origin: 'http://evil.example' }))).toThrow(ApiError)
    expect(() => assertSameOrigin(post({ origin: 'null' }))).toThrow(ApiError)
    expect(() => assertSameOrigin(post({ 'sec-fetch-site': 'cross-site' }))).toThrow(ApiError)
    expect(() => assertSameOrigin(post({ 'sec-fetch-site': 'same-origin' }))).not.toThrow()
    // behind a proxy the public host arrives in x-forwarded-host
    expect(() => assertSameOrigin(post({ origin: 'https://ctf.example.com', 'x-forwarded-host': 'ctf.example.com' }))).not.toThrow()
    expect(() => assertSameOrigin(post({ origin: 'https://ctf.example.com', host: 'ctf.example.com' }))).not.toThrow()
  })

  it('prefers the platform-set client IP headers', () => {
    expect(clientIp(req({ 'x-vercel-forwarded-for': '1.1.1.1', 'x-real-ip': '2.2.2.2', 'x-forwarded-for': '3.3.3.3' }))).toBe('1.1.1.1')
    expect(clientIp(req({ 'x-real-ip': '2.2.2.2', 'x-forwarded-for': '3.3.3.3' }))).toBe('2.2.2.2')
    expect(clientIp(req({ 'x-forwarded-for': '3.3.3.3, 4.4.4.4' }))).toBe('3.3.3.3')
    expect(clientIp(req())).toBe('unknown')
  })

  it('readJson insists on a small JSON object', async () => {
    const make = (body: string, type = 'application/json') => new Request('http://localhost/x', { method: 'POST', headers: { 'content-type': type }, body })
    expect(await readJson(make('{"a":1}'))).toEqual({ a: 1 })
    for (const [body, type, status] of [
      ['{"a":1}', 'text/plain', 415],
      ['not json', 'application/json', 400],
      ['[1,2]', 'application/json', 400],
      ['null', 'application/json', 400],
      ['{"a":"' + 'x'.repeat(30_000) + '"}', 'application/json', 413],
    ] as const) {
      await expect(readJson(make(body, type))).rejects.toMatchObject({ status })
    }
  })
})
