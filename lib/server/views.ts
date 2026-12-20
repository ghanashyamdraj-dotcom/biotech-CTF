import 'server-only'
import { HINT_COUNT, MAX_WRONG_ATTEMPTS, WRONG_COOLDOWN_SEC } from '@/config/rules'
import type {
  AdminOverview,
  AdminTeamRow,
  CardPayload,
  ChallengeDetailPayload,
  ChallengeStatePayload,
  LeaderboardPayload,
  TeamStatePayload,
  TimerPayload,
} from '@/lib/api-types'
import { toCard, toDetail } from '@/lib/public-challenge'
import { capPercent, computeStandings, pointsFor, type Standing } from '@/lib/scoring'
import { canViewContent, computeTimer, type TimerInfo } from '@/lib/timer'
import { resolveForTeam, teamIndexOf } from '@/lib/variants'
import type { AdjustmentRow, Challenge, EventRow, HintRow, SolveRow, SubmissionRow, TeamRow } from '@/lib/types'
import { allChallenges, getChallenge } from './content'
import * as store from './store'

/**
 * Builds the JSON each page polls. Everything a browser receives is assembled here, field by field,
 * which is what keeps answers and hint texts out of it.
 */
export interface Snapshot {
  nowMs: number
  event: EventRow
  timer: TimerInfo
  teams: TeamRow[]
  solves: SolveRow[]
  hints: HintRow[]
  adjustments: AdjustmentRow[]
}

export async function loadSnapshot(nowMs: number = Date.now()): Promise<Snapshot> {
  const [event, teams, solves, hints, adjustments] = await Promise.all([
    store.getEvent(),
    store.listTeams(),
    store.listSolves(),
    store.listHints(),
    store.listAdjustments(),
  ])
  return { nowMs, event, timer: computeTimer(event, nowMs), teams, solves, hints, adjustments }
}

export function timerPayload(snap: Pick<Snapshot, 'timer' | 'nowMs'>): TimerPayload {
  const { timer } = snap
  return {
    phase: timer.phase,
    durationMs: timer.durationMs,
    elapsedMs: timer.elapsedMs,
    remainingMs: timer.remainingMs,
    frozen: timer.frozen,
    serverNow: snap.nowMs,
  }
}

/** 'live' = the organizer's true standings. 'public' = what teams and the projector see (frozen near the end). */
export function standingsFor(snap: Snapshot, view: 'live' | 'public'): Standing[] {
  return computeStandings({
    teams: snap.teams,
    solves: snap.solves,
    adjustments: snap.adjustments,
    hints: snap.hints,
    cutoffElapsedSec: view === 'public' && snap.timer.frozen ? snap.timer.freezeFromSec : null,
  })
}

function hintLevels(hints: HintRow[], teamId: string): Map<string, number> {
  const levels = new Map<string, number>()
  for (const h of hints) {
    if (h.team_id === teamId && h.level > (levels.get(h.challenge_id) ?? 0)) levels.set(h.challenge_id, h.level)
  }
  return levels
}

// ---- team dashboard ----

export function buildTeamState(team: TeamRow, snap: Snapshot): TeamStatePayload {
  const live = standingsFor(snap, 'live').find((r) => r.teamId === team.id)
  const shown = standingsFor(snap, 'public').find((r) => r.teamId === team.id)
  const solves = new Map(snap.solves.filter((s) => s.team_id === team.id).map((s) => [s.challenge_id, s]))
  const levels = hintLevels(snap.hints, team.id)
  const challenges = allChallenges()

  let cards: CardPayload[] | null = null
  if (canViewContent(snap.timer)) {
    cards = challenges.map((c) => {
      const solve = solves.get(c.id)
      const level = solve ? solve.hint_level : (levels.get(c.id) ?? 0)
      return {
        ...toCard(c),
        solved: !!solve,
        pointsAwarded: solve ? solve.points_awarded : null,
        hintLevel: level,
        capPercent: capPercent(level),
        worth: solve ? solve.points_awarded : pointsFor(c.points, level),
      }
    })
  }

  return {
    timer: timerPayload(snap),
    team: {
      name: team.name,
      score: live?.score ?? 0,
      rank: shown?.rank ?? null,
      rankFrozen: snap.timer.frozen,
      solved: solves.size,
      total: challenges.length,
      hintsUsed: live?.hintsUsed ?? 0,
      teamCount: snap.teams.length,
    },
    challenges: cards,
  }
}

// ---- one challenge ----

export function buildChallengeState(team: TeamRow, challenge: Challenge, snap: Snapshot, submissions: SubmissionRow[]): ChallengeStatePayload {
  const solve = snap.solves.find((s) => s.team_id === team.id && s.challenge_id === challenge.id)
  const level = solve ? solve.hint_level : (hintLevels(snap.hints, team.id).get(challenge.id) ?? 0)
  const maxWrong = challenge.maxWrongAttempts ?? MAX_WRONG_ATTEMPTS

  const wrongRows = submissions.filter((s) => !s.correct)
  const lastWrongMs = wrongRows.length ? Date.parse(wrongRows[wrongRows.length - 1].created_at) : null
  const cooldownMs = solve || lastWrongMs === null ? 0 : Math.max(0, lastWrongMs + WRONG_COOLDOWN_SEC * 1000 - snap.nowMs)

  const canHint = !solve && level < HINT_COUNT
  return {
    solved: !!solve,
    pointsAwarded: solve ? solve.points_awarded : null,
    hintLevel: level,
    hintCaps: Array.from({ length: HINT_COUNT }, (_, i) => capPercent(i + 1)),
    capPercent: capPercent(level),
    worth: solve ? solve.points_awarded : pointsFor(challenge.points, level),
    // only hints the team has already unlocked are ever included
    unlockedHints: challenge.hints.slice(0, level),
    nextHint: canHint
      ? {
          level: level + 1,
          capPercent: capPercent(level + 1),
          worthAfter: pointsFor(challenge.points, level + 1),
          revealsAnswer: level + 1 === HINT_COUNT,
        }
      : null,
    wrong: wrongRows.length,
    maxWrong,
    attemptsLeft: Math.max(0, maxWrong - wrongRows.length),
    cooldownMs,
    locked: !solve && wrongRows.length >= maxWrong,
  }
}

export async function buildChallengeDetail(team: TeamRow, challengeId: string, snap: Snapshot): Promise<ChallengeDetailPayload | null> {
  const base = getChallenge(challengeId)
  if (!base) return null
  if (!canViewContent(snap.timer)) {
    return { timer: timerPayload(snap), teamName: team.name, available: false, challenge: null, state: null }
  }
  // the version of this challenge this team was given (teams are numbered in creation order, the order of snap.teams)
  const challenge = resolveForTeam(base, teamIndexOf(snap.teams.map((t) => t.id), team.id))
  const submissions = await store.teamChallengeSubmissions(team.id, challenge.id)
  return {
    timer: timerPayload(snap),
    teamName: team.name,
    available: true,
    challenge: toDetail(challenge),
    state: buildChallengeState(team, challenge, snap, submissions),
  }
}

// ---- leaderboard ----

export function buildLeaderboard(snap: Snapshot): LeaderboardPayload {
  const orderOf = new Map(allChallenges().map((c) => [c.id, c.order]))
  return {
    timer: timerPayload(snap),
    rows: standingsFor(snap, 'public').map((r) => ({
      rank: r.rank,
      name: r.name,
      score: r.score,
      solves: r.solveCount,
      lastSolveElapsedSec: r.lastSolveElapsedSec,
      firstBloods: r.firstBloods.map((id) => orderOf.get(id)).filter((n): n is number => n !== undefined).sort((a, b) => a - b),
    })),
    challengeCount: allChallenges().length,
    frozen: snap.timer.frozen,
    final: snap.timer.phase === 'ended',
  }
}

// ---- admin ----

export async function buildAdminOverview(nowMs: number = Date.now()): Promise<AdminOverview> {
  const [snap, focus, submissions, focusFeed, incidents, allMembers, emergencyFlags] = await Promise.all([
    loadSnapshot(nowMs),
    store.focusSummary(),
    store.recentSubmissions(80),
    store.recentFocus(60),
    store.listCompetitionIncidents(),
    store.listTeamMembers(),
    store.listTeamEmergencyFlags(),
  ])
  const membersByTeam = new Map<string, { fullName: string; usn: string; isLeader: boolean }[]>()
  for (const m of allMembers) {
    if (!membersByTeam.has(m.team_id)) membersByTeam.set(m.team_id, [])
    membersByTeam.get(m.team_id)!.push({ fullName: m.full_name, usn: m.usn, isLeader: m.is_leader })
  }
  const flagsMap = new Map(emergencyFlags.map((f) => [f.team_id, f]))
  const challenges = allChallenges()
  const orderOf = new Map(challenges.map((c) => [c.id, c.order]))
  const nameOf = new Map(snap.teams.map((t) => [t.id, t.name]))
  const teamOf = new Map(snap.teams.map((t) => [t.id, t]))
  const focusOf = new Map(focus.map((f) => [f.team_id, f]))
  const solved = new Set(snap.solves.map((s) => `${s.team_id}:${s.challenge_id}`))

  const teams: AdminTeamRow[] = standingsFor(snap, 'live').map((s) => {
    const team = teamOf.get(s.teamId)!
    const levels = hintLevels(snap.hints, s.teamId)
    const f = focusOf.get(s.teamId)
    const flag = flagsMap.get(s.teamId)
    return {
      id: s.teamId,
      name: s.name,
      members: team.members,
      registeredMembers: membersByTeam.get(s.teamId) ?? [],
      createdAt: team.created_at,
      sessionActive: Boolean(team.active_session_id),
      emergencyFlag: Boolean(flag?.is_active),
      emergencyFlagCreatedAt: flag?.created_at ?? null,
      emergencyFlagClearedAt: flag?.cleared_at ?? null,
      incidents: incidents.filter((incident) => incident.team_id === s.teamId).map((incident) => ({ id: incident.id, category: incident.category, route: incident.route, occurredAt: incident.occurred_at, recoveredAt: incident.recovered_at, signals: incident.signals })),
      score: s.score,
      solves: s.solveCount,
      hintsUsed: s.hintsUsed,
      rank: s.rank,
      mark: s.mark,
      lastSolveAt: s.lastSolveAt,
      lastSolveElapsedSec: s.lastSolveElapsedSec,
      firstBloods: s.firstBloods.map((id) => orderOf.get(id) ?? 0).sort((a, b) => a - b),
      blur: Number(f?.blur_count ?? 0),
      hidden: Number(f?.hidden_count ?? 0),
      lastFocusAt: f?.last_at ?? null,
      progress: Object.fromEntries(
        challenges.map((c) => [c.id, { hintLevel: levels.get(c.id) ?? 0, solved: solved.has(`${s.teamId}:${c.id}`) }]),
      ),
    }
  })

  return {
    timer: timerPayload(snap),
    event: {
      status: snap.event.status,
      durationSec: snap.event.duration_sec,
      freezeMinutes: snap.event.freeze_minutes,
      startedAt: snap.event.started_at,
    },
    challenges: challenges.map((c) => ({ id: c.id, order: c.order, title: c.title, points: c.points })),
    teams,
    submissions: submissions.map((s) => ({
      id: s.id,
      team: nameOf.get(s.team_id) ?? '?',
      challengeOrder: orderOf.get(s.challenge_id) ?? null,
      raw: s.raw_value,
      correct: s.correct,
      at: s.created_at,
    })),
    focusFeed: focusFeed.map((f) => ({ id: f.id, team: nameOf.get(f.team_id) ?? '?', type: f.type, at: f.created_at })),
    adjustments: [...snap.adjustments]
      .sort((a, b) => b.id - a.id)
      .slice(0, 30)
      .map((a) => ({ id: a.id, team: nameOf.get(a.team_id) ?? '?', delta: a.delta, reason: a.reason, at: a.created_at })),
    incidents: incidents.slice(0, 100).map((incident) => ({
      id: incident.id,
      teamId: incident.team_id,
      team: nameOf.get(incident.team_id) ?? '?',
      category: incident.category,
      route: incident.route,
      occurredAt: incident.occurred_at,
      recoveredAt: incident.recovered_at,
      signals: incident.signals,
      members: membersByTeam.get(incident.team_id) ?? [],
    })),
  }
}
