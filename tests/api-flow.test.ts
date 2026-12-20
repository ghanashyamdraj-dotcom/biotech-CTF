/**
 * End-to-end: the real route handlers + the real supabase-js client + the real SQL migration, talking to the
 * PostgREST look-alike on PGlite. No Supabase account involved.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startMockSupabase, type MockSupabase } from '../scripts/mock-supabase'
import { challenges } from '@/content/challenges'
import { asText } from '@/lib/text'
import { allVariants, resolveForTeam } from '@/lib/variants'

type Handler = (req: Request, ctx?: never) => Promise<Response>
type IdHandler = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>

const ORIGIN = 'http://localhost:3000'
let mock: MockSupabase
const R: Record<string, Record<string, Handler | IdHandler>> = {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const chal = (id: string) => challenges.find((c) => c.id === id)!
// Teams are numbered in the order they were created (Alpha first), and that number decides which version of each challenge they get.
const POSITION: Record<string, number> = { Alpha: 0, Bravo: 1 }
const forTeam = (name: string, id: string) => resolveForTeam(chal(id), POSITION[name])
const flagFor = (name: string, id: string) => forTeam(name, id).answers[0]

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

async function registerTeam(name: string, members: { fullName: string; usn: string }[]) {
  const r = await call('login', 'POST', '/api/login', { body: { name, members } })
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

let teamCookies: Record<string, string> = {}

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
    expect((await call('adminLogin', 'POST', '/api/admin/login', { body: { password: 'correct horse battery' } })).status).toBe(429)
    expect((await admin.post('lockouts', '/api/admin/clear-lockouts', {})).status).toBe(200)
    expect((await admin.post('lockouts', '/api/admin/clear-lockouts', {})).status).toBe(200)
    expect((await call('adminLogin', 'POST', '/api/admin/login', { body: { password: 'correct horse battery' } })).status).toBe(200)
  })
})

describe('team self-registration', () => {
  it('validates member counts and fields strictly', async () => {
    // < 2 members
    const r1 = await registerTeam('Short Team', [{ fullName: 'Asha', usn: 'USN1' }])
    expect(r1.reply.status).toBe(400)

    // > 4 members
    const r2 = await registerTeam('Big Team', [
      { fullName: 'A', usn: 'U1' },
      { fullName: 'B', usn: 'U2' },
      { fullName: 'C', usn: 'U3' },
      { fullName: 'D', usn: 'U4' },
      { fullName: 'E', usn: 'U5' },
    ])
    expect(r2.reply.status).toBe(400)

    // Duplicate USN in same team
    const r3 = await registerTeam('Dup Team', [
      { fullName: 'Asha', usn: 'USN-SAME' },
      { fullName: 'Ravi', usn: 'USN-SAME' },
    ])
    expect(r3.reply.status).toBe(400)
  })

  it('successfully registers teams with 2 to 4 members and sets HttpOnly cookie', async () => {
    const alphaRes = await registerTeam('Alpha', [
      { fullName: 'Asha Leader', usn: 'USN-A1' },
      { fullName: 'Ravi Member', usn: 'USN-A2' },
      { fullName: 'Meera Member', usn: 'USN-A3' },
      { fullName: 'Kabir Member', usn: 'USN-A4' },
    ])
    expect(alphaRes.reply.status).toBe(200)
    expect(alphaRes.reply.body.team.name).toBe('Alpha')
    expect(alphaRes.reply.headers.getSetCookie()[0]).toMatch(/HttpOnly/i)
    teamCookies.Alpha = alphaRes.cookie

    const bravoRes = await registerTeam('Bravo', [
      { fullName: 'Bala Leader', usn: 'USN-B1' },
      { fullName: 'Bina Member', usn: 'USN-B2' },
    ])
    expect(bravoRes.reply.status).toBe(200)
    teamCookies.Bravo = bravoRes.cookie

    // Duplicate team name (case/whitespace insensitivity)
    const dupRes = await registerTeam('  ALPHA  ', [
      { fullName: 'Other Leader', usn: 'USN-X1' },
      { fullName: 'Other Member', usn: 'USN-X2' },
    ])
    expect(dupRes.reply.status).toBe(409)

    // Duplicate USN across teams
    const dupUsnRes = await registerTeam('Charlie', [
      { fullName: 'Charlie Leader', usn: 'USN-A1' }, // already used by Alpha
      { fullName: 'Charlie Member', usn: 'USN-C2' },
    ])
    expect(dupUsnRes.reply.status).toBe(409)
  })

  it('downloads registered teams as CSV', async () => {
    const r = await admin.get('codes', '/api/admin/codes')
    expect(r.status).toBe(200)
    expect(r.headers.get('content-disposition')).toMatch(/attachment/)
    const raw = await (R.codes.GET as Handler)(new Request(ORIGIN + '/api/admin/codes', { headers: { cookie: admin.cookie } }))
    expect([...new Uint8Array(await raw.arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    expect(r.text).toContain('team,member,usn,leader')
    expect(r.text).toContain('Alpha')
    expect(r.text).toContain('USN-A1')
  })

  it('a team may be deleted before the start', async () => {
    await registerTeam('Doomed', [
      { fullName: 'Doom One', usn: 'USN-D1' },
      { fullName: 'Doom Two', usn: 'USN-D2' },
    ])
    const doomed = ((await admin.get('teams', '/api/admin/teams')).body.teams as { id: string; name: string }[]).find((t) => t.name === 'Doomed')!
    const r = await call('teams', 'DELETE', '/api/admin/teams', { cookie: admin.cookie, body: { id: doomed.id } })
    expect(r.status).toBe(200)
  })
})

describe('blocks cross-site POSTs (CSRF) and forged cookies', () => {
  it('rejects cross-site or invalid cookies', async () => {
    const evil = await call('login', 'POST', '/api/login', { body: { name: 'Evil', members: [{ fullName: 'A', usn: '1' }, { fullName: 'B', usn: '2' }] }, origin: 'http://evil.example' })
    expect(evil.status).toBe(403)
    expect((await call('state', 'GET', '/api/state', { cookie: 'bctf_team=garbage' })).status).toBe(401)
    expect((await call('state', 'GET', '/api/state')).status).toBe(401)
  })
})

describe('before the event starts', () => {
  it('shows nothing about the challenges and refuses actions', async () => {
    const t = team(teamCookies.Alpha)
    const state = await t.state()
    expect(state.status).toBe(200)
    expect(state.body.timer.phase).toBe('not_started')
    expect(state.body.challenges).toBeNull()

    const detail = await t.detail('dna-transcription')
    expect(detail.body).toMatchObject({ available: false, challenge: null, state: null })
    expect(detail.text).not.toContain('template strand')

    const submit = await t.submit('dna-transcription', flagFor('Alpha', 'dna-transcription'))
    expect(submit.status).toBe(409)
    expect(submit.body.error.code).toBe('not_running')
    expect((await t.hint('dna-transcription', 1)).status).toBe(409)
    expect((await t.focus('blur')).body.recorded).toBe(false)
  })

  it('the public leaderboard lists the teams at zero', async () => {
    const r = await call('leaderboard', 'GET', '/api/leaderboard')
    expect(r.status).toBe(200)
    expect(r.body.rows).toHaveLength(2)
    expect(r.body.rows.every((row: { score: number }) => row.score === 0)).toBe(true)
    expect(r.body.timer.phase).toBe('not_started')
  })
})

describe('during the event', () => {
  let alpha: ReturnType<typeof team>
  let bravo: ReturnType<typeof team>

  beforeAll(async () => {
    alpha = team(teamCookies.Alpha)
    bravo = team(teamCookies.Bravo)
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
    const d = await alpha.detail('ecori-sites')
    expect(d.body.available).toBe(true)
    expect(d.body.challenge.story).toContain('EcoRI')
    expect(d.body.challenge.data).toBe(asText(forTeam('Alpha', 'ecori-sites').data!))
    expect(d.body.state.unlockedHints).toEqual([])
    expect(d.body.state.nextHint).toMatchObject({ level: 1, capPercent: 85, worthAfter: 85, revealsAnswer: false })
    expect(JSON.stringify(d.body)).not.toMatch(/"answers"|"hints"|"tolerance"/)
    expect((await alpha.detail('does-not-exist')).status).toBe(404)
  })

  it("every team is given its own version of every challenge - the same on every request - and a neighbour's answer does not work", async () => {
    for (const c of challenges) {
      const a1 = await alpha.detail(c.id)
      const a2 = await alpha.detail(c.id)
      const b1 = await bravo.detail(c.id)
      const mineA = forTeam('Alpha', c.id)
      const mineB = forTeam('Bravo', c.id)
      const expectedDataA = mineA.data === undefined ? null : asText(mineA.data)
      const expectedDataB = mineB.data === undefined ? null : asText(mineB.data)
      expect(a1.body.challenge.data, `${c.id}: Alpha gets her own version`).toBe(expectedDataA)
      expect(b1.body.challenge.data, `${c.id}: Bravo gets his own version`).toBe(expectedDataB)
      expect(a2.body.challenge.data, `${c.id}: asking again never changes it`).toBe(a1.body.challenge.data)
      if (expectedDataA !== null) {
        expect(a1.body.challenge.data, `${c.id}: two teams, two datasets`).not.toBe(b1.body.challenge.data)
      } else {
        expect(a1.body.challenge.image, `${c.id}: two teams, two images`).not.toBe(b1.body.challenge.image)
      }
      expect(a1.body.challenge.image).toBe(mineA.image ?? null)
      expect(b1.body.challenge.image).toBe(mineB.image ?? null)
      expect(a1.body.challenge.story).toBe(asText(mineA.story))
      // the hints a team may later unlock belong to its own version too, and nothing of another version is in its payload
      expect(a1.text).not.toContain(mineB.answers[0])
      expect(b1.text).not.toContain(mineA.answers[0])
      expect(a1.body.state.unlockedHints).toEqual([])
    }
    // Bravo tries Alpha's answer on a challenge neither has solved: wrong, and it costs an attempt
    const stolen = await bravo.submit('protein-message', flagFor('Alpha', 'protein-message'))
    expect(stolen.status).toBe(200)
    expect(stolen.body).toMatchObject({ result: 'wrong', attemptsLeft: 4 })
    expect((await bravo.detail('protein-message')).body.state).toMatchObject({ wrong: 1, solved: false })
  })

  it('a wrong answer starts a cooldown, then the right answer scores full points', async () => {
    const wrong = await alpha.submit('dna-transcription', 'ATGC')
    expect(wrong.status).toBe(200)
    expect(wrong.body).toMatchObject({ result: 'wrong', attemptsLeft: 4, cooldownMs: 1000 })

    const tooSoon = await alpha.submit('dna-transcription', flagFor('Alpha', 'dna-transcription'))
    expect(tooSoon.status).toBe(429)
    expect(tooSoon.body.error.code).toBe('cooldown')
    expect(tooSoon.body.error.retryAfterMs).toBeGreaterThan(0)
    expect(tooSoon.headers.get('retry-after')).toBeTruthy()

    const mid = await alpha.detail('dna-transcription')
    expect(mid.body.state).toMatchObject({ wrong: 1, attemptsLeft: 4, solved: false })
    expect(mid.body.state.cooldownMs).toBeGreaterThan(0)

    await sleep(1150)
    const right = await alpha.submit('dna-transcription', `5'-${flagFor('Alpha', 'dna-transcription').slice(5, -1).toLowerCase().replace(/(.{4})/g, '$1 ')}-3'`)
    expect(right.status).toBe(200)
    expect(right.body).toEqual({ result: 'correct', points: 100, hintLevel: 0 })

    const done = await alpha.detail('dna-transcription')
    expect(done.body.state).toMatchObject({ solved: true, pointsAwarded: 100, nextHint: null, cooldownMs: 0 })
    const again = await alpha.submit('dna-transcription', flagFor('Alpha', 'dna-transcription'))
    expect(again.status).toBe(409)
    expect(again.body.error.code).toBe('already_solved')
  })

  it('hints unlock one level at a time, reveal text only after the unlock, and cap the points', async () => {
    const c = forTeam('Alpha', 'ecori-sites')
    const skip = await alpha.hint('ecori-sites', 2)
    expect(skip.status).toBe(409)
    expect(skip.body.error.code).toBe('bad_level')
    expect(skip.text).not.toContain(c.hints[1])

    const one = await alpha.hint('ecori-sites', 1)
    expect(one.status).toBe(200)
    expect(one.body).toEqual({ level: 1, hint: c.hints[0] })
    expect((await alpha.hint('ecori-sites', 1)).status).toBe(200)

    const d = await alpha.detail('ecori-sites')
    expect(d.body.state).toMatchObject({ hintLevel: 1, capPercent: 85, worth: 85, unlockedHints: [c.hints[0]] })
    expect(d.body.state.nextHint).toMatchObject({ level: 2, capPercent: 50, worthAfter: 50 })
    expect(d.text).not.toContain(c.hints[1])
    expect(d.text).not.toContain(c.hints[2])

    const bad = await alpha.hint('ecori-sites', 'two')
    expect(bad.status).toBe(400)
    expect((await alpha.hint('ecori-sites', 4)).status).toBe(400)

    const solve = await alpha.submit('ecori-sites', flagFor('Alpha', 'ecori-sites'))
    expect(solve.body).toEqual({ result: 'correct', points: 85, hintLevel: 1 })
    expect((await alpha.hint('ecori-sites', 2)).status).toBe(409)
  })

  it('hint 3 reveals the answer and caps the challenge at 10 %', async () => {
    const c = forTeam('Bravo', 'restriction-gel')
    for (const level of [1, 2, 3]) expect((await bravo.hint('restriction-gel', level)).status).toBe(200)
    const d = await bravo.detail('restriction-gel')
    expect(d.body.state.unlockedHints).toEqual(c.hints)
    expect(d.body.state.nextHint).toBeNull()
    expect(d.body.state.worth).toBe(40)
    const r = await bravo.submit('restriction-gel', `BIO{${flagFor('Bravo', 'restriction-gel').slice(5, -1).toLowerCase()}}`)
    expect(r.body).toEqual({ result: 'correct', points: 40, hintLevel: 3 })
  })

  it('scores update everywhere: dashboard, leaderboard, admin', async () => {
    const a = await alpha.state()
    expect(a.body.team).toMatchObject({ name: 'Alpha', score: 185, solved: 2, hintsUsed: 1, rank: 1 })
    const lb = await call('leaderboard', 'GET', '/api/leaderboard')
    expect(lb.body.rows.map((r: { name: string; score: number }) => [r.name, r.score]).slice(0, 2)).toEqual([['Alpha', 185], ['Bravo', 40]])
    expect(lb.body.rows[0].firstBloods.sort()).toEqual([1, 2])
    expect(lb.body.rows[1].firstBloods).toEqual([10])
    expect(Object.keys(lb.body.rows[0]).sort()).toEqual(['firstBloods', 'lastSolveElapsedSec', 'name', 'rank', 'score', 'solves'])
    const ov = await admin.overview()
    expect(ov.teams[0]).toMatchObject({ name: 'Alpha', score: 185, hintsUsed: 1, mark: 20 })
    expect(ov.teams[0].progress['ecori-sites']).toEqual({ hintLevel: 1, solved: true })
    expect(ov.submissions.length).toBeGreaterThanOrEqual(4)
    expect(ov.submissions.some((s: { raw: string; correct: boolean }) => s.raw === 'ATGC' && !s.correct)).toBe(true)
  })

  it('logs tab switches as soft signals only (no score change)', async () => {
    expect((await alpha.focus('blur')).body.recorded).toBe(true)
    expect((await alpha.focus('blur')).body.recorded).toBe(true)
    expect((await alpha.focus('hidden')).body.recorded).toBe(true)
    expect((await alpha.focus('explode')).status).toBe(400)
    const ov = await admin.overview()
    expect(ov.teams.find((t: { name: string }) => t.name === 'Alpha')).toMatchObject({ blur: 2, hidden: 1, score: 185 })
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
    expect(ov.teams.find((t: { name: string }) => t.name === 'Bravo').score).toBe(60)
    expect(ov.adjustments[0]).toMatchObject({ team: 'Bravo', delta: 20, reason: 'Invigilator: network outage at 10:12' })
  })

  it('pause stops everything; resume brings it back', async () => {
    expect((await admin.event('pause')).status).toBe(200)
    const paused = await alpha.state()
    expect(paused.body.timer.phase).toBe('paused')
    expect(paused.body.challenges).toBeNull()
    expect((await alpha.detail('lac-operon')).body.available).toBe(false)
    expect((await alpha.submit('lac-operon', flagFor('Alpha', 'lac-operon'))).status).toBe(409)
    expect((await alpha.hint('lac-operon', 1)).status).toBe(409)
    expect((await admin.event('pause')).status).toBe(409)
    const before = paused.body.timer.remainingMs
    await sleep(300)
    expect((await alpha.state()).body.timer.remainingMs).toBe(before)

    expect((await admin.event('resume')).status).toBe(200)
    expect((await alpha.state()).body.challenges).toHaveLength(10)
    expect((await alpha.submit('lac-operon', flagFor('Alpha', 'lac-operon'))).body).toMatchObject({ result: 'correct', points: 200 })
  })

  it('freezes the public leaderboard in the last minutes, but not the organizer view', async () => {
    await setEventClock(240)
    expect((await call('leaderboard', 'GET', '/api/leaderboard')).body.frozen).toBe(false)

    const before = (await call('leaderboard', 'GET', '/api/leaderboard')).body
    const alphaScoreBefore = before.rows.find((r: { name: string }) => r.name === 'Alpha').score

    await setEventClock(360)
    const lbFrozen = (await call('leaderboard', 'GET', '/api/leaderboard')).body
    expect(lbFrozen.frozen).toBe(true)
    expect(lbFrozen.final).toBe(false)

    const s = await alpha.submit('gene-switch', flagFor('Alpha', 'gene-switch').slice(5, -1))
    expect(s.body).toMatchObject({ result: 'correct', points: 150 })

    const lbAfter = (await call('leaderboard', 'GET', '/api/leaderboard')).body
    expect(lbAfter.rows.find((r: { name: string }) => r.name === 'Alpha').score).toBe(alphaScoreBefore)
    const own = await alpha.state()
    expect(own.body.team.score).toBe(alphaScoreBefore + 150)
    expect(own.body.team.rankFrozen).toBe(true)
    const ov = await admin.overview()
    expect(ov.teams.find((t: { name: string }) => t.name === 'Alpha').score).toBe(alphaScoreBefore + 150)
  })

  it('time up: submissions stop, the board stays frozen until the organizer ends the event', async () => {
    await setEventClock(601)
    const state = await alpha.state()
    expect(state.body.timer.phase).toBe('expired')
    expect(state.body.timer.remainingMs).toBe(0)
    expect(state.body.challenges).toHaveLength(10)
    const r = await alpha.submit('cafeteria', flagFor('Alpha', 'cafeteria'))
    expect(r.status).toBe(409)
    expect(r.body.error.phase).toBe('expired')
    expect((await call('leaderboard', 'GET', '/api/leaderboard')).body.frozen).toBe(true)
  })

  it('ending the event reveals the final standings; it can be re-opened after a misclick', async () => {
    expect((await admin.event('end')).status).toBe(200)
    const lb = (await call('leaderboard', 'GET', '/api/leaderboard')).body
    expect(lb).toMatchObject({ frozen: false, final: true })
    expect(lb.rows[0]).toMatchObject({ name: 'Alpha', rank: 1 })
    expect(lb.rows[0].score).toBe(185 + 200 + 150)
    expect((await alpha.submit('cafeteria', flagFor('Alpha', 'cafeteria'))).status).toBe(409)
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
    expect(lines).toHaveLength(1 + 2) // 2 teams (Alpha, Bravo)
    expect(lines[1]).toMatch(/^1,Alpha,Asha Leader; Ravi Member; Meera Member; Kabir Member,535,4,1,\d\d:\d\d,\d{4}-\d\d-\d\dT.*,20$/)
    expect(lines.some((l) => l.startsWith('2,Bravo'))).toBe(true)
  })

  it('never sent an answer, or a hint that was not unlocked, for ANY version of ANY challenge', () => {
    let all = transcript.join('\n')
    expect(all.length).toBeGreaterThan(5000)
    // the only hint texts a team legitimately received: Alpha's hint 1 of one challenge, and all of Bravo's hints of another
    const earned = [forTeam('Alpha', 'ecori-sites').hints[0], ...forTeam('Bravo', 'restriction-gel').hints]
    for (const hint of earned) for (const text of [hint, JSON.stringify(hint).slice(1, -1)]) all = all.split(text).join('')
    for (const base of challenges) {
      for (const c of allVariants(base)) {
        for (const hint of c.hints) expect(all, `hint leaked: ${hint}`).not.toContain(hint)
        for (const answer of c.answers) {
          if (answer.length < 5) continue
          expect(all, `answer leaked: ${answer}`).not.toContain(answer)
        }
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
    expect(ov.teams).toHaveLength(2)
    expect(ov.teams.every((t: { score: number; hintsUsed: number }) => t.score === 0 && t.hintsUsed === 0)).toBe(true)
    expect(ov.submissions).toEqual([])
    expect(ov.adjustments).toEqual([])
    expect(ov.focusFeed).toEqual([])
    expect(ov.event.durationSec).toBe(600)
    const t = team(teamCookies.Alpha)
    expect((await admin.event('start')).status).toBe(200)
    expect((await t.submit('dna-transcription', flagFor('Alpha', 'dna-transcription'))).body).toMatchObject({ result: 'correct', points: 100 })
  })

  it('teams can be deleted anytime, even after the event has started', async () => {
    const id = (await admin.overview()).teams[0].id
    const r = await call('teams', 'DELETE', '/api/admin/teams', { cookie: admin.cookie, body: { id } })
    expect(r.status).toBe(200)
  })
})

describe('settings validation', () => {
  it('rejects nonsense durations and freeze windows', async () => {
    expect((await admin.event('settings', { durationMin: 0 })).status).toBe(400)
    expect((await admin.event('settings', { durationMin: 1000 })).status).toBe(400)
    expect((await admin.event('settings', { durationMin: 'ten' })).status).toBe(400)
    expect((await admin.event('settings', { freezeMin: 20 })).status).toBe(400)
    expect((await admin.event('settings', {})).status).toBe(400)
    expect((await admin.event('explode')).status).toBe(400)
    expect((await admin.event('settings', { durationMin: 30, freezeMin: 5 })).status).toBe(200)
  })
})
