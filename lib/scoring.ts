import { HINT_PERCENT, MARK_BANDS, type MarkBand } from '@/config/rules'

/**
 * Scoring, ranking and lab marks. Pure functions - everything is passed in, nothing is fetched.
 */

/** Points a challenge is worth if solved with `hintLevel` hints unlocked (rounded half up). */
export function pointsFor(base: number, hintLevel: number, percents: readonly number[] = HINT_PERCENT): number {
  const level = Math.min(Math.max(hintLevel, 0), percents.length - 1)
  // integer maths first so 150 x 85 % is exactly 127.5 -> 128 (no floating point surprises)
  return Math.round((base * percents[level]) / 100)
}

/** The cap shown to teams: "Hint 2 caps this challenge at 50%". */
export function capPercent(hintLevel: number, percents: readonly number[] = HINT_PERCENT): number {
  return percents[Math.min(Math.max(hintLevel, 0), percents.length - 1)]
}

export function markForRank(rank: number, bands: MarkBand[] = MARK_BANDS): number {
  for (const b of bands) if (rank <= b.upTo) return b.mark
  return bands[bands.length - 1]?.mark ?? 0
}

export interface TeamLite {
  id: string
  name: string
  members?: string[]
}
export interface SolveLite {
  team_id: string
  challenge_id: string
  base_points: number
  hint_level: number
  points_awarded: number
  solved_at: string
  elapsed_sec: number
}
export interface AdjustLite {
  team_id: string
  delta: number
  elapsed_sec: number
}
export interface HintLite {
  team_id: string
  challenge_id: string
  level: number
}

export interface Standing {
  teamId: string
  name: string
  members: string[]
  score: number
  solveCount: number
  hintsUsed: number
  lastSolveAt: string | null
  lastSolveElapsedSec: number | null
  /** 1 = best. Teams identical on score, last-solve time AND hints share a rank (1,2,2,4). */
  rank: number
  /** Lab mark out of 20. Teams tied on score AND last-solve time share the better mark. */
  mark: number
  /** Challenge ids on which this team was the first to solve ("first blood"). */
  firstBloods: string[]
}

export interface StandingsInput {
  teams: TeamLite[]
  solves: SolveLite[]
  adjustments: AdjustLite[]
  hints: HintLite[]
  /** Only count solves/adjustments made before this many seconds of event time (the frozen public view). */
  cutoffElapsedSec?: number | null
  bands?: MarkBand[]
}

/**
 * Ranking: total points desc -> time of last scoring solve asc (earlier is better) -> fewer hints used.
 * Teams with no solves sort after teams with the same score that do.
 */
export function computeStandings(input: StandingsInput): Standing[] {
  const { teams, hints, bands = MARK_BANDS } = input
  const cutoff = input.cutoffElapsedSec ?? null
  const visible = <T extends { elapsed_sec: number }>(r: T) => cutoff === null || r.elapsed_sec < cutoff
  const solves = input.solves.filter(visible)
  const adjustments = input.adjustments.filter(visible)

  const byTeam = new Map<string, Standing & { lastMs: number }>()
  for (const t of teams) {
    byTeam.set(t.id, {
      teamId: t.id,
      name: t.name,
      members: t.members ?? [],
      score: 0,
      solveCount: 0,
      hintsUsed: 0,
      lastSolveAt: null,
      lastSolveElapsedSec: null,
      rank: 0,
      mark: 0,
      firstBloods: [],
      lastMs: Number.POSITIVE_INFINITY,
    })
  }

  for (const s of solves) {
    const row = byTeam.get(s.team_id)
    if (!row) continue
    row.score += s.points_awarded
    row.solveCount += 1
    const ms = Date.parse(s.solved_at)
    if (row.lastSolveAt === null || ms > Date.parse(row.lastSolveAt)) {
      row.lastSolveAt = s.solved_at
      row.lastSolveElapsedSec = s.elapsed_sec
    }
  }
  for (const a of adjustments) {
    const row = byTeam.get(a.team_id)
    if (row) row.score += a.delta
  }
  for (const h of hints) {
    const row = byTeam.get(h.team_id)
    if (row) row.hintsUsed += 1
  }
  for (const row of byTeam.values()) {
    row.lastMs = row.lastSolveAt ? Date.parse(row.lastSolveAt) : Number.POSITIVE_INFINITY
  }

  // first blood = earliest solve of each challenge
  const earliest = new Map<string, { teamId: string; ms: number }>()
  for (const s of solves) {
    if (!byTeam.has(s.team_id)) continue
    const ms = Date.parse(s.solved_at)
    const cur = earliest.get(s.challenge_id)
    if (!cur || ms < cur.ms) earliest.set(s.challenge_id, { teamId: s.team_id, ms })
  }
  for (const [challengeId, { teamId }] of earliest) byTeam.get(teamId)?.firstBloods.push(challengeId)

  const rows = [...byTeam.values()].sort(
    (a, b) =>
      b.score - a.score ||
      cmp(a.lastMs, b.lastMs) ||
      a.hintsUsed - b.hintsUsed ||
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  )

  // Ranks. `rank` shares a number only if score, time and hints are all identical;
  // the mark follows the stricter "score AND time" tie rule from the event rules.
  let prev: (typeof rows)[number] | undefined
  let markRank = 0
  rows.forEach((row, i) => {
    const sameAsPrev = prev && prev.score === row.score && prev.lastMs === row.lastMs && prev.hintsUsed === row.hintsUsed
    row.rank = sameAsPrev ? prev!.rank : i + 1
    const sameMarkGroup = prev && prev.score === row.score && prev.lastMs === row.lastMs
    if (!sameMarkGroup) markRank = row.rank
    row.mark = markForRank(markRank, bands)
    prev = row
  })

  return rows.map(({ lastMs: _lastMs, ...standing }) => {
    void _lastMs
    return standing
  })
}

/** Avoids Infinity - Infinity = NaN when two teams have no solves. */
function cmp(a: number, b: number): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}
