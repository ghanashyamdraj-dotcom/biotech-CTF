/**
 * Runs the REAL migration (supabase/migrations/0001_init.sql) on an embedded Postgres (PGlite) and tests the
 * atomic game rules that live in SQL: cooldown, attempt limit, solve-once, hint levels, reset, RLS.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { applyMigrations } from '../scripts/mock-supabase'

let pg: PGlite
let teamCounter = 0

beforeAll(async () => {
  pg = new PGlite()
  await pg.waitReady
  await applyMigrations(pg)
})
afterAll(async () => {
  await pg.close()
})

async function newTeam(): Promise<string> {
  teamCounter++
  const r = await pg.query<{ id: string }>(`insert into teams (name, code) values ($1, $2) returning id`, [`Team ${teamCounter}`, `CODE-${teamCounter}`])
  return r.rows[0].id
}

const T0 = Date.parse('2026-12-20T10:00:00.000Z')
const at = (sec: number) => new Date(T0 + sec * 1000).toISOString()
type Result = Record<string, number | string>

async function submit(
  team: string,
  challenge: string,
  correct: boolean,
  o: { sec?: number; base?: number; cooldown?: number; max?: number } = {},
): Promise<Result> {
  const r = await pg.query<{ r: Result }>(
    `select public.submit_answer($1::text::uuid, $2, $3, $4::text::boolean, $5::text::int, $6::text::int[], 60, $7::text::int, $8::text::int, $9::text::timestamptz) as r`,
    [team, challenge, correct ? 'right' : 'wrong', String(correct), String(o.base ?? 100), '{100,85,50,10}', String(o.cooldown ?? 5), String(o.max ?? 10), at(o.sec ?? 0)],
  )
  return r.rows[0].r
}

async function hint(team: string, challenge: string, level: number): Promise<Result> {
  const r = await pg.query<{ r: Result }>(`select public.unlock_hint($1::text::uuid, $2, $3::text::int, 3, $4::text::timestamptz) as r`, [team, challenge, String(level), at(0)])
  return r.rows[0].r
}

const count = async (table: string, team?: string) =>
  (await pg.query<{ n: number }>(`select count(*)::int as n from ${table}${team ? ` where team_id = '${team}'` : ''}`)).rows[0].n

describe('migration', () => {
  it('creates the single event_state row with the default settings', async () => {
    const r = await pg.query<Record<string, unknown>>(`select * from event_state`)
    expect(r.rows).toHaveLength(1)
    expect(r.rows[0]).toMatchObject({ id: 1, status: 'not_started', duration_sec: 1800, freeze_minutes: 5, total_paused_sec: 0, started_at: null })
  })

  it('is safe to run twice (nothing is lost)', async () => {
    const team = await newTeam()
    await applyMigrations(pg)
    expect(await count('event_state')).toBe(1)
    expect((await pg.query(`select 1 from teams where id = $1`, [team])).rows).toHaveLength(1)
  })

  it('has row level security on every table and no policies at all', async () => {
    const tables = ['teams', 'event_state', 'hint_unlocks', 'submissions', 'solves', 'focus_events', 'point_adjustments', 'login_attempts']
    const r = await pg.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname = any($1::text[])`,
      [tables],
    )
    expect(r.rows).toHaveLength(tables.length)
    for (const row of r.rows) expect(row.relrowsecurity, row.relname).toBe(true)
    expect((await pg.query<{ n: number }>(`select count(*)::int as n from pg_policies`)).rows[0].n).toBe(0)
  })

  it('gives the public anon / authenticated roles no access to tables or functions', async () => {
    const team = await newTeam()
    for (const role of ['anon', 'authenticated']) {
      await pg.exec(`set role ${role}`)
      try {
        await expect(pg.query(`select * from teams`)).rejects.toThrow(/permission denied/)
        await expect(pg.query(`insert into teams (name, code) values ('x', 'y')`)).rejects.toThrow(/permission denied/)
        await expect(pg.query(`select public.unlock_hint('${team}'::uuid, 'c', 1)`)).rejects.toThrow(/permission denied/)
        await expect(pg.query(`select public.reset_event()`)).rejects.toThrow(/permission denied/)
      } finally {
        await pg.exec(`reset role`)
      }
    }
  })

  it('the service role can call every function', async () => {
    await pg.exec(`set role service_role`)
    try {
      await expect(pg.query(`select * from public.focus_summary()`)).resolves.toBeDefined()
    } finally {
      await pg.exec(`reset role`)
    }
  })
})

describe('table constraints', () => {
  it('rejects bad data', async () => {
    const team = await newTeam()
    await expect(pg.query(`insert into hint_unlocks (team_id, challenge_id, level) values ($1, 'c', 4)`, [team])).rejects.toThrow()
    await expect(pg.query(`insert into point_adjustments (team_id, delta, reason) values ($1, 0, 'zero')`, [team])).rejects.toThrow()
    await expect(pg.query(`insert into point_adjustments (team_id, delta, reason) values ($1, 5, '   ')`, [team])).rejects.toThrow()
    await expect(pg.query(`insert into focus_events (team_id, type) values ($1, 'zoom')`, [team])).rejects.toThrow()
    await expect(pg.query(`update event_state set status = 'finished' where id = 1`)).rejects.toThrow()
    await expect(pg.query(`insert into event_state (id) values (2)`)).rejects.toThrow()
    await expect(pg.query(`insert into teams (name, code) values ('dupe', 'CODE-1')`)).rejects.toThrow(/unique|duplicate/)
  })

  it('a team can only solve a challenge once (unique constraint)', async () => {
    const team = await newTeam()
    await pg.query(`insert into solves (team_id, challenge_id, base_points, hint_level, points_awarded) values ($1, 'c', 100, 0, 100)`, [team])
    await expect(
      pg.query(`insert into solves (team_id, challenge_id, base_points, hint_level, points_awarded) values ($1, 'c', 100, 0, 100)`, [team]),
    ).rejects.toThrow(/unique|duplicate/)
  })

  it('deleting a team removes its data', async () => {
    const team = await newTeam()
    await submit(team, 'c', true)
    await pg.query(`delete from teams where id = $1`, [team])
    expect(await count('solves', team)).toBe(0)
    expect(await count('submissions', team)).toBe(0)
  })
})

describe('submit_answer', () => {
  it('awards full points for a correct answer with no hints, once', async () => {
    const team = await newTeam()
    expect(await submit(team, 'a', true, { base: 100 })).toMatchObject({ status: 'correct', points: 100, hint_level: 0 })
    expect(await submit(team, 'a', true, { sec: 60 })).toMatchObject({ status: 'already_solved' })
    expect(await count('solves', team)).toBe(1)
    expect(await count('submissions', team)).toBe(1)
  })

  it('records elapsed seconds and base points on the solve', async () => {
    const team = await newTeam()
    await submit(team, 'a', true, { base: 250 })
    const r = await pg.query(`select base_points, elapsed_sec, hint_level, points_awarded from solves where team_id = $1`, [team])
    expect(r.rows[0]).toEqual({ base_points: 250, elapsed_sec: 60, hint_level: 0, points_awarded: 250 })
  })

  it('pays out by the highest hint unlocked at solve time', async () => {
    const results: number[] = []
    for (const level of [0, 1, 2, 3]) {
      const team = await newTeam()
      for (let l = 1; l <= level; l++) await hint(team, 'a', l)
      const r = await submit(team, 'a', true, { base: 150 })
      expect(r.hint_level).toBe(level)
      results.push(r.points as number)
    }
    expect(results).toEqual([150, 128, 75, 15]) // 127.5 rounds half up
  })

  it('a wrong answer starts a cooldown; requests inside it are blocked and NOT logged', async () => {
    const team = await newTeam()
    expect(await submit(team, 'a', false, { sec: 0 })).toMatchObject({ status: 'wrong', wrong: 1, attempts_left: 9, cooldown_ms: 5000 })
    const blocked = await submit(team, 'a', true, { sec: 2 }) // even the right answer must wait
    expect(blocked).toMatchObject({ status: 'cooldown', retry_in_ms: 3000, wrong: 1, attempts_left: 9 })
    expect(await count('submissions', team)).toBe(1)
    expect(await count('solves', team)).toBe(0)
    // blocked requests do not extend the cooldown
    expect(await submit(team, 'a', true, { sec: 4.9 })).toMatchObject({ status: 'cooldown' })
    expect(await submit(team, 'a', true, { sec: 5 })).toMatchObject({ status: 'correct' })
  })

  it('cooldown is per challenge, and per team', async () => {
    const team = await newTeam()
    const other = await newTeam()
    await submit(team, 'a', false, { sec: 0 })
    expect(await submit(team, 'b', false, { sec: 1 })).toMatchObject({ status: 'wrong' })
    expect(await submit(other, 'a', false, { sec: 1 })).toMatchObject({ status: 'wrong' })
  })

  it('locks a challenge after the maximum number of wrong answers - even for the right answer', async () => {
    const team = await newTeam()
    for (let i = 1; i <= 3; i++) {
      expect(await submit(team, 'a', false, { sec: i * 10, max: 3 })).toMatchObject({ status: 'wrong', wrong: i, attempts_left: 3 - i })
    }
    expect(await submit(team, 'a', true, { sec: 100, max: 3 })).toMatchObject({ status: 'locked', attempts_left: 0 })
    expect(await submit(team, 'a', false, { sec: 200, max: 3 })).toMatchObject({ status: 'locked' })
    expect(await count('submissions', team)).toBe(3)
    expect(await count('solves', team)).toBe(0)
    // other challenges are unaffected
    expect(await submit(team, 'b', true, { sec: 100, max: 3 })).toMatchObject({ status: 'correct' })
  })

  it('wrong answers before the solve do not change the points', async () => {
    const team = await newTeam()
    await submit(team, 'a', false, { sec: 0 })
    await submit(team, 'a', false, { sec: 10 })
    expect(await submit(team, 'a', true, { sec: 20, base: 200 })).toMatchObject({ status: 'correct', points: 200, wrong: 2 })
  })

  it('parallel correct submissions: exactly one solve', async () => {
    const team = await newTeam()
    const results = await Promise.all(Array.from({ length: 12 }, () => submit(team, 'a', true)))
    expect(results.filter((r) => r.status === 'correct')).toHaveLength(1)
    expect(results.filter((r) => r.status === 'already_solved')).toHaveLength(11)
    expect(await count('solves', team)).toBe(1)
  })

  it('parallel wrong submissions cannot bypass the cooldown', async () => {
    const team = await newTeam()
    const results = await Promise.all(Array.from({ length: 20 }, () => submit(team, 'a', false, { sec: 0 })))
    expect(results.filter((r) => r.status === 'wrong')).toHaveLength(1)
    expect(results.filter((r) => r.status === 'cooldown')).toHaveLength(19)
    expect(await count('submissions', team)).toBe(1)
  })
})

describe('unlock_hint', () => {
  it('only goes up one level at a time', async () => {
    const team = await newTeam()
    expect(await hint(team, 'a', 2)).toMatchObject({ status: 'bad_level', level: 0 })
    expect(await hint(team, 'a', 3)).toMatchObject({ status: 'bad_level', level: 0 })
    expect(await hint(team, 'a', 0)).toMatchObject({ status: 'bad_level' })
    expect(await hint(team, 'a', 1)).toMatchObject({ status: 'ok', level: 1 })
    expect(await hint(team, 'a', 1)).toMatchObject({ status: 'already_unlocked', level: 1 }) // double click
    expect(await hint(team, 'a', 3)).toMatchObject({ status: 'bad_level', level: 1 })
    expect(await hint(team, 'a', 2)).toMatchObject({ status: 'ok', level: 2 })
    expect(await hint(team, 'a', 3)).toMatchObject({ status: 'ok', level: 3 })
    expect(await hint(team, 'a', 4)).toMatchObject({ status: 'bad_level', level: 3 })
    expect(await count('hint_unlocks', team)).toBe(3)
  })

  it('is per team and per challenge', async () => {
    const team = await newTeam()
    const other = await newTeam()
    await hint(team, 'a', 1)
    expect(await hint(other, 'a', 1)).toMatchObject({ status: 'ok' })
    expect(await hint(team, 'b', 1)).toMatchObject({ status: 'ok' })
  })

  it('is refused once the challenge is solved', async () => {
    const team = await newTeam()
    await submit(team, 'a', true)
    expect(await hint(team, 'a', 1)).toMatchObject({ status: 'already_solved' })
    expect(await count('hint_unlocks', team)).toBe(0)
  })

  it('parallel unlocks of the same level create exactly one row', async () => {
    const team = await newTeam()
    const results = await Promise.all(Array.from({ length: 8 }, () => hint(team, 'a', 1)))
    expect(results.filter((r) => r.status === 'ok')).toHaveLength(1)
    expect(await count('hint_unlocks', team)).toBe(1)
  })
})

describe('focus_summary and reset_event', () => {
  it('counts tab switches per team', async () => {
    const team = await newTeam()
    await pg.exec(`insert into focus_events (team_id, type) values ('${team}', 'blur'), ('${team}', 'blur'), ('${team}', 'hidden')`)
    const r = await pg.query<{ blur_count: string | number; hidden_count: string | number }>(`select * from public.focus_summary() where team_id = $1`, [team])
    expect(r.rows).toHaveLength(1)
    expect(Number(r.rows[0].blur_count)).toBe(2)
    expect(Number(r.rows[0].hidden_count)).toBe(1)
  })

  it('reset_event wipes the event but keeps the teams', async () => {
    const team = await newTeam()
    await hint(team, 'a', 1)
    await submit(team, 'a', true)
    await pg.exec(`insert into focus_events (team_id, type) values ('${team}', 'blur')`)
    await pg.exec(`insert into point_adjustments (team_id, delta, reason) values ('${team}', 10, 'test')`)
    await pg.exec(`insert into login_attempts (ip, kind) values ('1.2.3.4', 'team')`)
    await pg.exec(`update event_state set status = 'running', started_at = now(), total_paused_sec = 30, duration_sec = 900 where id = 1`)

    const teamsBefore = await count('teams')
    await pg.query(`select public.reset_event()`)

    for (const table of ['submissions', 'solves', 'hint_unlocks', 'focus_events', 'point_adjustments', 'login_attempts']) {
      expect(await count(table), table).toBe(0)
    }
    expect(await count('teams')).toBe(teamsBefore)
    const ev = (await pg.query<Record<string, unknown>>(`select * from event_state`)).rows[0]
    expect(ev).toMatchObject({ status: 'not_started', started_at: null, paused_at: null, total_paused_sec: 0, ended_at: null })
    expect(ev.duration_sec).toBe(900) // the organizer's duration setting survives a reset
  })
})
