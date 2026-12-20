import 'server-only'
import { db, unwrap } from './db'
import type { AdjustmentRow, CompetitionIncidentRow, EventRow, EventStatus, FocusRow, HintRow, SolveRow, SubmissionRow, TeamMemberRow, TeamRow } from '@/lib/types'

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
  const rows = await selectAll<TeamRow>('teams', ['created_at', 'name'])
  const sessions = unwrap(await db().from('team_sessions').select('team_id,id,expires_at,last_seen_at,revoked_at'), 'read team sessions') as { team_id: string; id: string; expires_at: string; last_seen_at: string; revoked_at: string | null }[]
  const active = new Map(sessions.filter((session) => !session.revoked_at && Date.parse(session.expires_at) > Date.now()).map((session) => [session.team_id, session]))
  return rows.map((team) => {
    const session = active.get(team.id)
    return { ...team, normalized_name: team.normalized_name ?? team.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase(), active_session_id: session?.id ?? null, session_expires_at: session?.expires_at ?? null, session_last_seen_at: session?.last_seen_at ?? null }
  })
}

/** Team ids in creation order - the same order as listTeams(). It decides which version of each challenge a team gets (lib/variants.ts). */
export async function listTeamIdsInOrder(): Promise<string[]> {
  return (await selectAll<{ id: string }>('teams', ['created_at', 'name'])).map((t) => t.id)
}

export async function getTeam(id: string): Promise<TeamRow | null> {
  if (!UUID.test(id)) return null
  const rows = unwrap(await db().from('teams').select('*').eq('id', id), 'read team') as TeamRow[]
  return rows[0] ? { ...rows[0], normalized_name: rows[0].normalized_name ?? rows[0].name.trim().replace(/\s+/g, ' ').toLocaleLowerCase(), active_session_id: null, session_expires_at: null, session_last_seen_at: null } : null
}

export async function listTeamMembers(teamId?: string): Promise<TeamMemberRow[]> {
  let q = db().from('team_members').select('*').order('created_at', { ascending: true })
  if (teamId) q = q.eq('team_id', teamId)
  return unwrap(await q, 'read team members') as TeamMemberRow[]
}

export async function registerTeam(input: {
  name: string
  members: { fullName: string; usn: string; isLeader: boolean }[]
  tokenHash: string
  expiresAt: string
}): Promise<string> {
  const result = unwrap(await db().rpc('register_team', {
    p_name: input.name,
    p_members: input.members,
    p_token_hash: input.tokenHash,
    p_expires_at: input.expiresAt,
  }), 'register team')
  return String(result)
}

export async function findActiveTeamSession(tokenHash: string): Promise<{ team_id: string; session_id: string } | null> {
  const rows = unwrap(await db().from('team_sessions').select('id,team_id,expires_at,revoked_at').eq('token_hash', tokenHash), 'find team session') as { id: string; team_id: string; expires_at: string; revoked_at: string | null }[]
  const row = rows[0]
  if (!row || row.revoked_at || Date.parse(row.expires_at) <= Date.now()) return null
  return { team_id: row.team_id, session_id: row.id }
}

export async function revokeTeamSession(teamId: string, action = 'force_logout'): Promise<void> {
  unwrap(await db().rpc('revoke_team_session', { p_team_id: teamId, p_action: action }), 'revoke team session')
}

export async function insertTeams(rows: { name: string; code?: string | null; members?: string[]; normalized_name?: string }[]): Promise<TeamRow[]> {
  return unwrap(await db().from('teams').insert(rows.map((row) => ({ ...row, normalized_name: row.normalized_name ?? row.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase() }))).select(), 'create teams') as TeamRow[]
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

export async function insertCompetitionIncident(row: { teamId: string; sessionId: string; category: CompetitionIncidentRow['category']; route: string; signals: string[] }): Promise<CompetitionIncidentRow> {
  const rows = unwrap(await db().from('competition_incidents').insert({ team_id: row.teamId, session_id: row.sessionId, category: row.category, route: row.route, signals: row.signals }).select(), 'save competition incident') as CompetitionIncidentRow[]
  const incident = rows[0]
  try {
    await db().from('team_emergency_flags').upsert({
      team_id: row.teamId,
      is_active: true,
      cleared_at: null,
      cleared_by_admin_id: null,
    }, { onConflict: 'team_id' })
  } catch {
    // graceful fallback
  }
  return incident
}

export async function clearTeamEmergencyFlag(teamId: string): Promise<void> {
  try {
    unwrap(await db().from('team_emergency_flags').upsert({
      team_id: teamId,
      is_active: false,
      cleared_at: new Date().toISOString(),
      cleared_by_admin_id: 'organizer',
    }, { onConflict: 'team_id' }), 'clear team emergency flag')
  } catch {
    // graceful fallback
  }
}

export async function listTeamEmergencyFlags(): Promise<{ team_id: string; is_active: boolean; created_at: string; cleared_at: string | null }[]> {
  try {
    const res = await db().from('team_emergency_flags').select('*')
    if (res.error) return []
    return (res.data ?? []) as any
  } catch {
    return []
  }
}

export async function listCompetitionIncidents(teamId?: string): Promise<CompetitionIncidentRow[]> {
  let q = db().from('competition_incidents').select('*').order('occurred_at', { ascending: false })
  if (teamId) q = q.eq('team_id', teamId)
  return unwrap(await q, 'read competition incidents') as CompetitionIncidentRow[]
}

export async function recoverCompetitionIncident(id: string, teamId: string, route: string): Promise<void> {
  unwrap(await db().from('competition_incidents').update({ recovered_at: new Date().toISOString(), recovery_route: route }).eq('id', id).eq('team_id', teamId), 'recover competition incident')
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
