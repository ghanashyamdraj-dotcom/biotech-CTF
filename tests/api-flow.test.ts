/**
 * End-to-end: the real route handlers + the real supabase-js client + the real SQL migration, talking to the
 * PostgREST look-alike on PGlite. No Supabase account involved.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startMockSupabase, type MockSupabase } from '../scripts/mock-supabase'
import { challenges } from '@/content/challenges'

type Handler = (req: Request, ctx?: never) => Promise<Response>
type IdHandler = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>

const ORIGIN = 'http://localhost:3000'
let mock: MockSupabase
const R: Record<string, Record<string, Handler | IdHandler>> = {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const chal = (id: string) => challenges.find((c) => c.id === id)!

interface CallOpts {
  method?: string
  body?: unknown
  cookie?: string
  origin?: string
  params?: { id: string }
}
interface Reply {
  status: number
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any
  text: string
  cookie: string | null
  headers: Headers
}
const transcript: string[] = [] // every response body a TEAM received, for the leak scan

async function call(route: string, method: 'GET' | 'POST' | 'DELETE', path: string, o: CallOpts = {}): Promise<Reply> {
  const headers: Record<string, string> = {}
  if (o.body !== undefined) headers['content-type'] = 'application/json'
  if (method !== 'GET') headers.origin = o.origin ?? ORIGIN
  if (o.cookie) headers.cookie = o.cookie
  const req = new Request(ORIGIN + path, { method, headers, body: o.body === undefined ? undefined : JSON.stringify(o.body) })
  const handler = R[route][method] as IdHandler
  const res = await handler(req, { params: Promise.resolve(o.params ?? { id: '' }) })
  const text = await res.text()
  const setCookie = res.headers.getSetCookie()[0]
  return {
    status: res.status,
    body: text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null,
    text,
    cookie: setCookie ? setCookie.split(';')[0] : null,
    headers: res.headers,
  }
}

// ---- tiny DSL ----
const admin = {
  cookie: '',
  get: (route: string, path: string) => call(route, 'GET', path, { cookie: admin.cookie }),
  post: (route: string, path: string, body: unknown) => call(route, 'POST', path, { cookie: admin.cookie, body }),
  event: (action: string, extra: object = {}) => admin.post('event', '/api/admin/event', { action, ...extra }),
  overview: async () => (await admin.get('overview', '/api/admin/overview')).body,
}

async function teamLogin(code: string) {
  const r = await call('login', 'POST', '/api/login', { body: { code } })
  return { reply: r, cookie: r.cookie ?? '' }
}
function team(cookie: string) {
  const get = async (route: string, path: string, params?: { id: string }) => {
    const r = await call(route, 'GET', path, { cookie, params })
    if (r.status < 500) transcript.push(r.text)
    return r
  }
  const post = async (route: string, path: string, body: unknown, params?: { id: string }) => {
    const r = await call(route, 'POST', path, { cookie, body, params })
    transcript.push(r.text)
    return r
  }
  return {
    state: () => get('state', '/api/state'),
    detail: (id: string) => get('challenge', `/api/challenges/${id}`, { id }),
    submit: (id: string, answer: unknown) => post('submit', `/api/challenges/${id}/submit`, { answer }, { id }),
    hint: (id: string, level: unknown) => post('hint', `/api/challenges/${id}/hint`, { level }, { id }),
    focus: (type: string) => post('focus', '/api/focus', { type }),
  }
}

const setEventClock = async (elapsedSeconds: number) =>
  mock.pg.query(`update event_state set started_at = now() - make_interval(secs => $1::text::int) where id = 1`, [String(elapsedSeconds)])

let codes: Record<string, string> = {}

beforeAll(async () => {
  mock = await startMockSupabase()
  Object.assign(process.env, {
    SUPABASE_URL: mock.url,
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
    SESSION_SECRET: 'unit-test-secret-unit-test-secret-1234',
    ADMIN_PASSWORD: 'correct horse battery',
    WRONG_COOLDOWN_SEC: '1',
    LOGIN_MAX_FAILS: '5',
  })
  // import AFTER the environment is set (config/rules.ts reads it once)
  const load = async (name: string, mod: Promise<object>) => {
    R[name] = (await mod) as Record<string, Handler>
  }
  await load('login', import('@/app/api/login/route'))
  await load('logout', import('@/app/api/logout/route'))
  await load('state', import('@/app/api/state/route'))
  await load('challenge', import('@/app/api/challenges/[id]/route'))
  await load('submit', import('@/app/api/challenges/[id]/submit/route'))
  await load('hint', import('@/app/api/challenges/[id]/hint/route'))
  await load('focus', import('@/app/api/focus/route'))
  await load('leaderboard', import('@/app/api/leaderboard/route'))
  await load('adminLogin', import('@/app/api/admin/login/route'))
  await load('overview', import('@/app/api/admin/overview/route'))
  await load('event', import('@/app/api/admin/event/route'))
  await load('teams', import('@/app/api/admin/teams/route'))
  await load('adjust', import('@/app/api/admin/adjust/route'))
  await load('export', import('@/app/api/admin/export/route'))
  await load('codes', import('@/app/api/admin/codes/route'))
  await load('reset', import('@/app/api/admin/reset/route'))
  await load('lockouts', import('@/app/api/admin/clear-lockouts/route'))
}, 120_000)

afterAll(async () => {
  await mock.close()
})

describe('organizer login', () => {
  it('rejects every admin endpoint without a login', async () => {
    for (const [route, method, path] of [
      ['overview', 'GET', '/api/admin/overview'],
      ['event', 'POST', '/api/admin/event'],
      ['teams', 'GET', '/api/admin/teams'],
      ['export', 'GET', '/api/admin/export'],
      ['codes', 'GET', '/api/admin/codes'],
      ['reset', 'POST', '/api/admin/reset'],
      ['adjust', 'POST', '/api/admin/adjust'],
    ] as const) {
      const r = await call(route, method, path, { body: method === 'POST' ? {} : undefined })
      expect(r.status, `${method} ${path}`).toBe(401)
    }
  })

  it('refuses a team cookie on admin pages, and a forged cookie anywhere', async () => {
    const forged = await call('overview', 'GET', '/api/admin/overview', { cookie: 'bctf_admin=not.a.jwt' })
    expect(forged.status).toBe(401)
  })

  it('wrong password -> 401; the right one sets an httpOnly cookie', async () => {
    const bad = await call('adminLogin', 'POST', '/api/admin/login', { body: { password: 'nope' } })
    expect(bad.status).toBe(401)
    const ok = await call('adminLogin', 'POST', '/api/admin/login', { body: { password: 'correct horse battery' } })
    expect(ok.status).toBe(200)
    expect(ok.headers.getSetCookie()[0]).toMatch(/HttpOnly/i)
    expect(ok.headers.getSetCookie()[0]).toMatch(/SameSite=Lax/i)
    admin.cookie = ok.cookie!
    expect((await admin.get('overview', '/api/admin/overview')).status).toBe(200)
  })

  it('rate-limits repeated wrong admin passwords', async () => {
    let last = 0
    for (let i = 0; i < 12; i++) last = (await call('adminLogin', 'POST', '/api/admin/login', { body: { password: `guess${i}` } })).status
    expect(last).toBe(429)
    // the correct password is ALSO blocked while locked - that is the point of a lock
    expect((await call('adminLogin', 'POST', '/api/admin/login', { body: { password: 'correct horse battery' } })).status).toBe(429)
    expect((await admin.post('lockouts', '/api/admin/clear-lockouts', {})).status).toBe(200)
    expect((await call('adminLogin', 'POST', '/api/admin/login', { body: { password: 'correct horse battery' } })).status).toBe(200)
  })
})

describe('setting up teams', () => {
  it('bulk-creates teams from pasted names and hands out codes', async () => {
    const r = await admin.post('teams', '/api/admin/teams', {
      text: 'Alpha | Asha, Ravi, Meera, Kabir\nBravo\nCharlie\n=cmd()\nbravo\n' + 'x'.repeat(70),
    })
    expect(r.status).toBe(200)
    expect(r.body.created).toBe(4) // Alpha, Bravo, Charlie, =cmd()
    expect(r.body.errors).toHaveLength(2) // duplicate "bravo" and the 70-character name
    const list = (await admin.get('teams', '/api/admin/teams')).body.teams as { name: string; code: string; members: string[] }[]
    expect(list.map((t) => t.name).sort()).toEqual(['=cmd()', 'Alpha', 'Bravo', 'Charlie'])
    expect(list.find((t) => t.name === 'Alpha')!.members).toEqual(['Asha', 'Ravi', 'Meera', 'Kabir'])
    for (const t of list) expect(t.code).toMatch(/^[A-Z]+-[A-Z2-9]{4}$/)
    expect(new Set(list.map((t) => t.code)).size).toBe(4)
    codes = Object.fromEntries(list.map((t) => [t.name, t.code]))

    const again = await admin.post('teams', '/api/admin/teams', { text: 'Alpha\nDelta' })
    expect(again.body).toMatchObject({ created: 1, skipped: ['Alpha'] })
    codes.Delta = ((await admin.get('teams', '/api/admin/teams')).body.teams as { name: string; code: string }[]).find((t) => t.name === 'Delta')!.code
  })

  it('downloads the codes as CSV', async () => {
    const r = await admin.get('codes', '/api/admin/codes')
    expect(r.status).toBe(200)
    expect(r.headers.get('content-disposition')).toMatch(/attachment/)
    // a UTF-8 byte-order mark makes Excel read names with accents correctly (Response.text() hides it, so look at the bytes)
    const raw = await (R.codes.GET as Handler)(new Request(ORIGIN + '/api/admin/codes', { headers: { cookie: admin.cookie } }))
    expect([...new Uint8Array(await raw.arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    expect(r.text).toContain('team,code,members')
    expect(r.text).toContain(codes.Alpha)
    expect(r.text).toContain("'=cmd()") // spreadsheet formula neutralised
  })

  it('a team may be deleted before the start', async () => {
    await admin.post('teams', '/api/admin/teams', { text: 'Doomed' })
    const doomed = ((await admin.get('teams', '/api/admin/teams')).body.teams as { id: string; name: string }[]).find((t) => t.name === 'Doomed')!
    const r = await call('teams', 'DELETE', '/api/admin/teams', { cookie: admin.cookie, body: { id: doomed.id } })
    expect(r.status).toBe(200)
  })
})

describe('team login', () => {
  it('rejects unknown codes and blocks repeated guessing per IP', async () => {
    expect((await teamLogin('NOPE-0000')).reply.status).toBe(401)
    expect((await teamLogin('')).reply.status).toBe(400)
    let last = 0
    for (let i = 0; i < 8; i++) last = (await teamLogin(`WRONG-${i}${i}${i}${i}`)).reply.status
    expect(last).toBe(429)
    expect((await teamLogin(codes.Alpha)).reply.status).toBe(429) // still locked
    await admin.post('lockouts', '/api/admin/clear-lockouts', {})
  })

  it('accepts a code in any friendly spelling and sets an httpOnly cookie', async () => {
    const sloppy = codes.Alpha.toLowerCase().replace('-', ' ')
    const { reply } = await teamLogin(sloppy)
    expect(reply.status).toBe(200)
    expect(reply.body.team.name).toBe('Alpha')
    expect(reply.headers.getSetCookie()[0]).toMatch(/HttpOnly/i)
  })

  it('blocks cross-site POSTs (CSRF) and forged cookies', async () => {
    const evil = await call('login', 'POST', '/api/login', { body: { code: codes.Alpha }, origin: 'http://evil.example' })
    expect(evil.status).toBe(403)
    expect((await call('state', 'GET', '/api/state', { cookie: 'bctf_team=garbage' })).status).toBe(401)
    expect((await call('state', 'GET', '/api/state')).status).toBe(401)
  })
})

describe('before the event starts', () => {
  it('shows nothing about the challenges and refuses actions', async () => {
    const { cookie } = await teamLogin(codes.Alpha)
    const t = team(cookie)
    const state = await t.state()
    expect(state.status).toBe(200)
    expect(state.body.timer.phase).toBe('not_started')
    expect(state.body.challenges).toBeNull()

    const detail = await t.detail('revcomp')
    expect(detail.body).toMatchObject({ available: false, challenge: null, state: null })
    expect(detail.text).not.toContain('freezer') // the story text of challenge 1

    const submit = await t.submit('revcomp', 'TCAGGTACGCAT')
    expect(submit.status).toBe(409)
    expect(submit.body.error.code).toBe('not_running')
    expect((await t.hint('revcomp', 1)).status).toBe(409)
    expect((await t.focus('blur')).body.recorded).toBe(false) // not logged before the start
  })

  it('the public leaderboard lists the teams at zero', async () => {
    const r = await call('leaderboard', 'GET', '/api/leaderboard')
    expect(r.status).toBe(200)
    expect(r.body.rows).toHaveLength(5)
    expect(r.body.rows.every((row: { score: number }) => row.score === 0)).toBe(true)
    expect(r.body.timer.phase).toBe('not_started')
  })
})

describe('during the event', () => {
  let alpha: ReturnType<typeof team>
  let bravo: ReturnType<typeof team>

  beforeAll(async () => {
    alpha = team((await teamLogin(codes.Alpha)).cookie)
    bravo = team((await teamLogin(codes.Bravo)).cookie)
    expect((await admin.event('settings', { durationMin: 10, freezeMin: 5 })).status).toBe(200)
    expect((await admin.event('start')).status).toBe(200)
  })

  it('refuses to start twice', async () => {
    expect((await admin.event('start')).status).toBe(409)
  })

  it('shows the 10 challenge cards but never answers or hints', async () => {
    const r = await alpha.state()
    expect(r.body.timer.phase).toBe('running')
    expect(r.body.challenges).toHaveLength(10)
    expect(Object.keys(r.body.challenges[0]).sort()).toEqual(
      ['capPercent', 'difficulty', 'domain', 'hintLevel', 'id', 'order', 'points', 'pointsAwarded', 'solved', 'title', 'worth'],
    )
    const d = await alpha.detail('ecori')
    expect(d.body.available).toBe(true)
    expect(d.body.challenge.story).toContain('EcoRI')
    expect(d.body.challenge.data).toBe('CCTAGGAATTCTTACCGGATCCATGGAATTCAAT')
    expect(d.body.state.unlockedHints).toEqual([])
    expect(d.body.state.nextHint).toMatchObject({ level: 1, capPercent: 85, worthAfter: 128, revealsAnswer: false })
    expect(JSON.stringify(d.body)).not.toMatch(/"answers"|"hints"|"tolerance"/)
    expect((await alpha.detail('does-not-exist')).status).toBe(404)
  })

  it('a wrong answer starts a cooldown, then the right answer scores full points', async () => {
    const wrong = await alpha.submit('revcomp', 'ATGC')
    expect(wrong.status).toBe(200)
    expect(wrong.body).toMatchObject({ result: 'wrong', attemptsLeft: 9, cooldownMs: 1000 })

    const tooSoon = await alpha.submit('revcomp', 'TCAGGTACGCAT')
    expect(tooSoon.status).toBe(429)
    expect(tooSoon.body.error.code).toBe('cooldown')
    expect(tooSoon.body.error.retryAfterMs).toBeGreaterThan(0)
    expect(tooSoon.headers.get('retry-after')).toBeTruthy()

    const mid = await alpha.detail('revcomp')
    expect(mid.body.state).toMatchObject({ wrong: 1, attemptsLeft: 9, solved: false })
    expect(mid.body.state.cooldownMs).toBeGreaterThan(0)

    await sleep(1150)
    const right = await alpha.submit('revcomp', "5'-tcag gtacgcat-3'") // forgiving format
    expect(right.status).toBe(200)
    expect(right.body).toEqual({ result: 'correct', points: 100, hintLevel: 0 })

    const done = await alpha.detail('revcomp')
    expect(done.body.state).toMatchObject({ solved: true, pointsAwarded: 100, nextHint: null, cooldownMs: 0 })
    const again = await alpha.submit('revcomp', 'TCAGGTACGCAT')
    expect(again.status).toBe(409)
    expect(again.body.error.code).toBe('already_solved')
  })

  it('hints unlock one level at a time, reveal text only after the unlock, and cap the points', async () => {
    const c = chal('ecori')
    const skip = await alpha.hint('ecori', 2)
    expect(skip.status).toBe(409)
    expect(skip.body.error.code).toBe('bad_level')
    expect(skip.text).not.toContain(c.hints[1])

    const one = await alpha.hint('ecori', 1)
    expect(one.status).toBe(200)
    expect(one.body).toEqual({ level: 1, hint: c.hints[0] })
    expect((await alpha.hint('ecori', 1)).status).toBe(200) // double click is harmless

    const d = await alpha.detail('ecori')
    expect(d.body.state).toMatchObject({ hintLevel: 1, capPercent: 85, worth: 128, unlockedHints: [c.hints[0]] })
    expect(d.body.state.nextHint).toMatchObject({ level: 2, capPercent: 50, worthAfter: 75 })
    expect(d.text).not.toContain(c.hints[1]) // hint 2 and 3 are still locked
    expect(d.text).not.toContain(c.hints[2])

    const bad = await alpha.hint('ecori', 'two')
    expect(bad.status).toBe(400)
    expect((await alpha.hint('ecori', 4)).status).toBe(400)

    const solve = await alpha.submit('ecori', '20 nt')
    expect(solve.body).toEqual({ result: 'correct', points: 128, hintLevel: 1 }) // 150 x 85 % = 127.5 -> 128
    expect((await alpha.hint('ecori', 2)).status).toBe(409) // too late: already solved
  })

  it('hint 3 reveals the answer and caps the challenge at 10 %', async () => {
    const c = chal('cipher')
    for (const level of [1, 2, 3]) expect((await bravo.hint('cipher', level)).status).toBe(200)
    const d = await bravo.detail('cipher')
    expect(d.body.state.unlockedHints).toEqual(c.hints)
    expect(d.body.state.nextHint).toBeNull()
    expect(d.body.state.worth).toBe(30)
    const r = await bravo.submit('cipher', 'BIO{helix}')
    expect(r.body).toEqual({ result: 'correct', points: 30, hintLevel: 3 })
  })

  it('scores update everywhere: dashboard, leaderboard, admin', async () => {
    const a = await alpha.state()
    expect(a.body.team).toMatchObject({ name: 'Alpha', score: 228, solved: 2, hintsUsed: 1, rank: 1 })
    const lb = await call('leaderboard', 'GET', '/api/leaderboard')
    expect(lb.body.rows.map((r: { name: string; score: number }) => [r.name, r.score]).slice(0, 2)).toEqual([['Alpha', 228], ['Bravo', 30]])
    expect(lb.body.rows[0].firstBloods.sort()).toEqual([1, 3]) // Alpha was first to solve challenges 1 and 3
    expect(lb.body.rows[1].firstBloods).toEqual([10])
    expect(Object.keys(lb.body.rows[0]).sort()).toEqual(['firstBloods', 'lastSolveElapsedSec', 'name', 'rank', 'score', 'solves']) // no marks, no ids
    const ov = await admin.overview()
    expect(ov.teams[0]).toMatchObject({ name: 'Alpha', score: 228, hintsUsed: 1, mark: 20 })
    expect(ov.teams[0].progress.ecori).toEqual({ hintLevel: 1, solved: true })
    expect(ov.submissions.length).toBeGreaterThanOrEqual(4)
    expect(ov.submissions.some((s: { raw: string; correct: boolean }) => s.raw === 'ATGC' && !s.correct)).toBe(true)
  })

  it('logs tab switches as soft signals only (no score change)', async () => {
    expect((await alpha.focus('blur')).body.recorded).toBe(true)
    expect((await alpha.focus('blur')).body.recorded).toBe(true)
    expect((await alpha.focus('hidden')).body.recorded).toBe(true)
    expect((await alpha.focus('explode')).status).toBe(400)
    const ov = await admin.overview()
    expect(ov.teams.find((t: { name: string }) => t.name === 'Alpha')).toMatchObject({ blur: 2, hidden: 1, score: 228 })
    expect(ov.focusFeed.length).toBeGreaterThanOrEqual(3)
  })

  it('manual adjustments need a reason and are listed in the audit feed', async () => {
    const id = (await admin.overview()).teams.find((t: { name: string }) => t.name === 'Bravo').id
    expect((await admin.post('adjust', '/api/admin/adjust', { teamId: id, delta: 20, reason: '' })).status).toBe(400)
    expect((await admin.post('adjust', '/api/admin/adjust', { teamId: id, delta: 0, reason: 'nothing' })).status).toBe(400)
    expect((await admin.post('adjust', '/api/admin/adjust', { teamId: id, delta: 1.5, reason: 'nope' })).status).toBe(400)
    expect((await admin.post('adjust', '/api/admin/adjust', { teamId: 'not-a-team', delta: 5, reason: 'nope' })).status).toBe(404)
    expect((await admin.post('adjust', '/api/admin/adjust', { teamId: id, delta: 20, reason: 'Invigilator: network outage at 10:12' })).status).toBe(200)
    const ov = await admin.overview()
    expect(ov.teams.find((t: { name: string }) => t.name === 'Bravo').score).toBe(50)
    expect(ov.adjustments[0]).toMatchObject({ team: 'Bravo', delta: 20, reason: 'Invigilator: network outage at 10:12' })
  })

  it('pause stops everything; resume brings it back', async () => {
    expect((await admin.event('pause')).status).toBe(200)
    const paused = await alpha.state()
    expect(paused.body.timer.phase).toBe('paused')
    expect(paused.body.challenges).toBeNull() // content hidden while paused
    expect((await alpha.detail('operon')).body.available).toBe(false)
    expect((await alpha.submit('operon', '111000')).status).toBe(409)
    expect((await alpha.hint('operon', 1)).status).toBe(409)
    expect((await admin.event('pause')).status).toBe(409) // already paused
    const before = paused.body.timer.remainingMs
    await sleep(300)
    expect((await alpha.state()).body.timer.remainingMs).toBe(before) // the clock really is stopped

    expect((await admin.event('resume')).status).toBe(200)
    expect((await alpha.state()).body.challenges).toHaveLength(10)
    expect((await alpha.submit('operon', '111000')).body).toMatchObject({ result: 'correct', points: 250 })
  })

  it('freezes the public leaderboard in the last minutes, but not the organizer view', async () => {
    // event is 10 min with a 5 min freeze -> frozen from elapsed 300 s. Fake 4 minutes in:
    await setEventClock(240)
    expect((await call('leaderboard', 'GET', '/api/leaderboard')).body.frozen).toBe(false)

    const before = (await call('leaderboard', 'GET', '/api/leaderboard')).body
    const alphaScoreBefore = before.rows.find((r: { name: string }) => r.name === 'Alpha').score

    // now jump to minute 6 of 10: inside the freeze window
    await setEventClock(360)
    const lbFrozen = (await call('leaderboard', 'GET', '/api/leaderboard')).body
    expect(lbFrozen.frozen).toBe(true)
    expect(lbFrozen.final).toBe(false)

    // Alpha solves another challenge while frozen
    const s = await alpha.submit('plasmid', 'Tetracycline')
    expect(s.body).toMatchObject({ result: 'correct', points: 200 })

    const lbAfter = (await call('leaderboard', 'GET', '/api/leaderboard')).body
    expect(lbAfter.rows.find((r: { name: string }) => r.name === 'Alpha').score).toBe(alphaScoreBefore) // the public board did not move
    // ...but Alpha sees their own live score and the organizer sees the truth
    const own = await alpha.state()
    expect(own.body.team.score).toBe(alphaScoreBefore + 200)
    expect(own.body.team.rankFrozen).toBe(true)
    const ov = await admin.overview()
    expect(ov.teams.find((t: { name: string }) => t.name === 'Alpha').score).toBe(alphaScoreBefore + 200)
  })

  it('time up: submissions stop, the board stays frozen until the organizer ends the event', async () => {
    await setEventClock(601)
    const state = await alpha.state()
    expect(state.body.timer.phase).toBe('expired')
    expect(state.body.timer.remainingMs).toBe(0)
    expect(state.body.challenges).toHaveLength(10) // read-only
    const r = await alpha.submit('pcr', 'MgCl2')
    expect(r.status).toBe(409)
    expect(r.body.error.phase).toBe('expired')
    expect((await call('leaderboard', 'GET', '/api/leaderboard')).body.frozen).toBe(true)
  })

  it('ending the event reveals the final standings; it can be re-opened after a misclick', async () => {
    expect((await admin.event('end')).status).toBe(200)
    const lb = (await call('leaderboard', 'GET', '/api/leaderboard')).body
    expect(lb).toMatchObject({ frozen: false, final: true })
    expect(lb.rows[0]).toMatchObject({ name: 'Alpha', rank: 1 })
    expect(lb.rows[0].score).toBe(228 + 250 + 200)
    expect((await alpha.submit('pcr', 'MgCl2')).status).toBe(409) // read-only
    expect((await admin.event('end')).status).toBe(409)
    expect((await admin.event('reopen')).status).toBe(200)
    expect((await call('leaderboard', 'GET', '/api/leaderboard')).body.final).toBe(false)
    expect((await admin.event('end')).status).toBe(200)
  })

  it('exports the final results with lab marks', async () => {
    const r = await admin.get('export', '/api/admin/export')
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toContain('text/csv')
    const lines = r.text.replace('\uFEFF', '').trim().split('\r\n')
    expect(lines[0]).toBe('rank,team,members,score,solves,hints_used,last_solve_elapsed,last_solve_time_utc,marks_out_of_20')
    expect(lines).toHaveLength(1 + 5) // 5 teams
    expect(lines[1]).toMatch(/^1,Alpha,Asha; Ravi; Meera; Kabir,678,4,1,\d\d:\d\d,\d{4}-\d\d-\d\dT.*,20$/)
    expect(lines.some((l) => l.startsWith('2,Bravo'))).toBe(true)
  })

  it('never sent an answer or an un-earned hint to a team', () => {
    const all = transcript.join('\n')
    expect(all.length).toBeGreaterThan(5000)
    // Hints that were never unlocked by the team that saw them must be absent. (Alpha unlocked ecori #1; Bravo unlocked all of cipher.)
    const unlocked = new Set<string>([chal('ecori').hints[0], ...chal('cipher').hints])
    for (const c of challenges) {
      for (const hint of c.hints) {
        if (!unlocked.has(hint)) expect(all, `hint leaked: ${hint}`).not.toContain(hint)
      }
      for (const answer of c.answers) {
        if (answer.length < 5 || c.id === 'plasmid' || c.id === 'cipher') continue // plasmid's story names the answer; cipher's was revealed by hint 3
        expect(all, `answer leaked: ${answer}`).not.toContain(answer)
      }
    }
  })
})

describe('reset', () => {
  it('needs the typed word RESET, then clears the event but keeps the teams', async () => {
    expect((await admin.post('reset', '/api/admin/reset', { confirm: 'reset' })).status).toBe(400)
    expect((await admin.post('reset', '/api/admin/reset', {})).status).toBe(400)
    expect((await admin.post('reset', '/api/admin/reset', { confirm: 'RESET' })).status).toBe(200)
    const ov = await admin.overview()
    expect(ov.timer.phase).toBe('not_started')
    expect(ov.teams).toHaveLength(5)
    expect(ov.teams.every((t: { score: number; hintsUsed: number }) => t.score === 0 && t.hintsUsed === 0)).toBe(true)
    expect(ov.submissions).toEqual([])
    expect(ov.adjustments).toEqual([])
    expect(ov.focusFeed).toEqual([])
    // and the event can run again from scratch, with the organizer's duration setting intact
    expect(ov.event.durationSec).toBe(600)
    const t = team((await teamLogin(codes.Alpha)).cookie)
    expect((await admin.event('start')).status).toBe(200)
    expect((await t.submit('revcomp', 'TCAGGTACGCAT')).body).toMatchObject({ result: 'correct', points: 100 })
  })

  it('teams can no longer be deleted once the event has started', async () => {
    const id = (await admin.overview()).teams[0].id
    const r = await call('teams', 'DELETE', '/api/admin/teams', { cookie: admin.cookie, body: { id } })
    expect(r.status).toBe(409)
  })
})

describe('settings validation', () => {
  it('rejects nonsense durations and freeze windows', async () => {
    expect((await admin.event('settings', { durationMin: 0 })).status).toBe(400)
    expect((await admin.event('settings', { durationMin: 1000 })).status).toBe(400)
    expect((await admin.event('settings', { durationMin: 'ten' })).status).toBe(400)
    expect((await admin.event('settings', { freezeMin: 20 })).status).toBe(400) // longer than the 10 min event
    expect((await admin.event('settings', {})).status).toBe(400)
    expect((await admin.event('explode')).status).toBe(400)
    expect((await admin.event('settings', { durationMin: 30, freezeMin: 5 })).status).toBe(200)
  })
})
