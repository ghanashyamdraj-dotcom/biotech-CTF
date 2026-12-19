import 'server-only'
import { db, unwrap } from './db'
import type { AdjustmentRow, EventRow, EventStatus, FocusRow, HintRow, SolveRow, SubmissionRow, TeamRow } from '@/lib/types'

/**
 * Every database read and write the app does, in one file. Nothing here makes decisions - the rules live in
 * lib/*.ts (pure) and in the SQL functions (atomic).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PAGE = 1000 // Supabase returns at most 1000 rows per request

async function selectAll<T>(table: string, orderBy: string[]): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    let q = db().from(table).select('*')
    for (const col of orderBy) q = q.order(col, { ascending: true })
    const page = unwrap(await q.range(from, from + PAGE - 1), `read ${table}`) as T[]
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

// ---- event ----

export async function getEvent(): Promise<EventRow> {
  const rows = unwrap(await db().from('event_state').select('*').eq('id', 1), 'read event_state') as EventRow[]
  if (!rows[0]) throw new Error('event_state row is missing. Run the SQL migration (supabase/migrations/0001_init.sql) or `npm run seed`.')
  return rows[0]
}

/** Updates the event row only while its status is one of `whenStatus`. Returns null if the guard did not match. */
export async function patchEvent(patch: Partial<EventRow>, whenStatus?: EventStatus[]): Promise<EventRow | null> {
  let q = db().from('event_state').update(patch).eq('id', 1)
  if (whenStatus) q = q.in('status', whenStatus)
  const rows = unwrap(await q.select(), 'update event_state') as EventRow[]
  return rows[0] ?? null
}

// ---- teams ----

export async function listTeams(): Promise<TeamRow[]> {
  return selectAll<TeamRow>('teams', ['created_at', 'name'])
}

export async function getTeam(id: string): Promise<TeamRow | null> {
  if (!UUID.test(id)) return null
  const rows = unwrap(await db().from('teams').select('*').eq('id', id), 'read team') as TeamRow[]
  return rows[0] ?? null
}

export async function findTeamByCode(code: string): Promise<TeamRow | null> {
  const rows = unwrap(await db().from('teams').select('*').eq('code', code), 'find team') as TeamRow[]
  return rows[0] ?? null
}

export async function insertTeams(rows: { name: string; code: string; members: string[] }[]): Promise<TeamRow[]> {
  return unwrap(await db().from('teams').insert(rows).select(), 'create teams') as TeamRow[]
}

export async function deleteTeam(id: string): Promise<void> {
  unwrap(await db().from('teams').delete().eq('id', id), 'delete team')
}

// ---- results ----

export async function listSolves(): Promise<SolveRow[]> {
  return selectAll<SolveRow>('solves', ['team_id', 'challenge_id'])
}

export async function listHints(): Promise<HintRow[]> {
  return selectAll<HintRow>('hint_unlocks', ['team_id', 'challenge_id', 'level'])
}

export async function listAdjustments(): Promise<AdjustmentRow[]> {
  return selectAll<AdjustmentRow>('point_adjustments', ['id'])
}

export async function insertAdjustment(row: { team_id: string; delta: number; reason: string; elapsed_sec: number }): Promise<void> {
  unwrap(await db().from('point_adjustments').insert(row), 'save adjustment')
}

export async function teamChallengeSubmissions(teamId: string, challengeId: string): Promise<SubmissionRow[]> {
  return unwrap(
    await db().from('submissions').select('*').eq('team_id', teamId).eq('challenge_id', challengeId).order('created_at', { ascending: true }),
    'read submissions',
  ) as SubmissionRow[]
}

export async function recentSubmissions(limit: number): Promise<SubmissionRow[]> {
  return unwrap(await db().from('submissions').select('*').order('created_at', { ascending: false }).limit(limit), 'read submissions') as SubmissionRow[]
}

// ---- focus events (soft signals) ----

export async function insertFocus(teamId: string, type: 'blur' | 'hidden'): Promise<void> {
  unwrap(await db().from('focus_events').insert({ team_id: teamId, type }), 'save focus event')
}

export interface FocusSummaryRow {
  team_id: string
  blur_count: number | string
  hidden_count: number | string
  last_at: string | null
}

export async function focusSummary(): Promise<FocusSummaryRow[]> {
  return unwrap(await db().rpc('focus_summary'), 'focus summary') as FocusSummaryRow[]
}

export async function recentFocus(limit: number): Promise<FocusRow[]> {
  return unwrap(await db().from('focus_events').select('*').order('created_at', { ascending: false }).limit(limit), 'read focus events') as FocusRow[]
}

// ---- login rate limit ----

export async function countLoginFails(ip: string, kind: string, sinceIso: string): Promise<number> {
  const res = await db().from('login_attempts').select('id', { count: 'exact', head: true }).eq('ip', ip).eq('kind', kind).gte('created_at', sinceIso)
  if (res.error) throw new Error(`count login attempts: ${res.error.message}`)
  return res.count ?? 0
}

export async function recordLoginFail(ip: string, kind: string): Promise<void> {
  unwrap(await db().from('login_attempts').insert({ ip, kind }), 'record login attempt')
}

export async function clearLoginFails(): Promise<void> {
  unwrap(await db().from('login_attempts').delete().gt('id', 0), 'clear login attempts')
}

// ---- atomic game rules (SQL functions) ----

export interface SubmitArgs {
  p_team: string
  p_challenge: string
  p_raw: string
  p_correct: boolean
  p_base_points: number
  p_percents: number[]
  p_elapsed_sec: number
  p_cooldown_sec: number
  p_max_wrong: number
}

export type SubmitRpcResult =
  | { status: 'correct'; points: number; hint_level: number; wrong: number }
  | { status: 'wrong'; wrong: number; attempts_left: number; cooldown_ms: number }
  | { status: 'cooldown'; retry_in_ms: number; wrong: number; attempts_left: number }
  | { status: 'locked'; wrong: number; attempts_left: number }
  | { status: 'already_solved' }

export async function rpcSubmit(args: SubmitArgs): Promise<SubmitRpcResult> {
  return unwrap(await db().rpc('submit_answer', args), 'submit answer') as SubmitRpcResult
}

export interface HintArgs {
  p_team: string
  p_challenge: string
  p_level: number
  p_max_level: number
}

export type HintRpcResult =
  | { status: 'ok'; level: number }
  | { status: 'already_unlocked'; level: number }
  | { status: 'bad_level'; level: number }
  | { status: 'already_solved' }

export async function rpcUnlockHint(args: HintArgs): Promise<HintRpcResult> {
  return unwrap(await db().rpc('unlock_hint', args), 'unlock hint') as HintRpcResult
}

export async function rpcResetEvent(): Promise<void> {
  unwrap(await db().rpc('reset_event'), 'reset event')
}
