import { toCsv } from './csv'
import { mmss } from './format'
import type { Standing } from './scoring'

/** Final results for the lab marks sheet: one row per team, best first. */
export function resultsCsv(standings: Standing[]): string {
  const header = ['rank', 'team', 'members', 'score', 'solves', 'hints_used', 'last_solve_elapsed', 'last_solve_time_utc', 'marks_out_of_20']
  const rows = standings.map((s) => [
    s.rank,
    s.name,
    s.members.join('; '),
    s.score,
    s.solveCount,
    s.hintsUsed,
    s.lastSolveElapsedSec === null ? '' : mmss(s.lastSolveElapsedSec),
    s.lastSolveAt ?? '',
    s.mark,
  ])
  return toCsv([header, ...rows])
}

/** The sheet to print and hand out. */
export function codesCsv(teams: { name: string; code: string; members: string[] }[]): string {
  return toCsv([['team', 'code', 'members'], ...teams.map((t) => [t.name, t.code, t.members.join('; ')])])
}
