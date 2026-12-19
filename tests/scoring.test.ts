import { describe, expect, it } from 'vitest'
import { capPercent, computeStandings, markForRank, pointsFor, type SolveLite, type TeamLite } from '@/lib/scoring'
import { HINT_PERCENT, MARK_BANDS } from '@/config/rules'

describe('hint multipliers', () => {
  it('uses 100 / 85 / 50 / 10 %', () => {
    expect([...HINT_PERCENT]).toEqual([100, 85, 50, 10])
    expect([0, 1, 2, 3].map((h) => capPercent(h))).toEqual([100, 85, 50, 10])
  })
  it('awards the right points for every starter challenge value', () => {
    expect([0, 1, 2, 3].map((h) => pointsFor(100, h))).toEqual([100, 85, 50, 10])
    expect([0, 1, 2, 3].map((h) => pointsFor(150, h))).toEqual([150, 128, 75, 15]) // 127.5 rounds half up
    expect([0, 1, 2, 3].map((h) => pointsFor(200, h))).toEqual([200, 170, 100, 20])
    expect([0, 1, 2, 3].map((h) => pointsFor(250, h))).toEqual([250, 213, 125, 25]) // 212.5 rounds half up
    expect([0, 1, 2, 3].map((h) => pointsFor(300, h))).toEqual([300, 255, 150, 30])
  })
  it('never goes outside the table', () => {
    expect(pointsFor(100, -1)).toBe(100)
    expect(pointsFor(100, 9)).toBe(10)
  })
})

describe('lab marks', () => {
  it('maps ranks to marks as specified', () => {
    const expected: [number, number][] = [
      [1, 20], [6, 20], [7, 19], [8, 19], [9, 18], [10, 18], [11, 17], [12, 17],
      [13, 16], [14, 16], [15, 15], [16, 15], [17, 14], [18, 14], [40, 14],
    ]
    for (const [rank, mark] of expected) expect(markForRank(rank), `rank ${rank}`).toBe(mark)
  })
  it('is a config array with a floor of 14', () => {
    expect(Array.isArray(MARK_BANDS)).toBe(true)
    expect(Math.min(...MARK_BANDS.map((b) => b.mark))).toBe(14)
  })
})

// ---- standings helpers ----
const T0 = Date.parse('2026-12-20T10:00:00.000Z')
const teams = (n: number): TeamLite[] => Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, name: `Team ${String(i + 1).padStart(2, '0')}` }))
const solve = (team: string, challenge: string, points: number, minute: number, hint = 0): SolveLite => ({
  team_id: team,
  challenge_id: challenge,
  base_points: points,
  hint_level: hint,
  points_awarded: points,
  solved_at: new Date(T0 + minute * 60_000).toISOString(),
  elapsed_sec: minute * 60,
})
const standings = (i: Partial<Parameters<typeof computeStandings>[0]> & { teams: TeamLite[] }) =>
  computeStandings({ solves: [], adjustments: [], hints: [], ...i })

describe('standings: ordering', () => {
  it('sorts by total points, highest first', () => {
    const rows = standings({ teams: teams(3), solves: [solve('t1', 'a', 100, 5), solve('t2', 'a', 300, 6), solve('t3', 'a', 200, 7)] })
    expect(rows.map((r) => r.teamId)).toEqual(['t2', 't3', 't1'])
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3])
  })

  it('breaks a points tie by EARLIER last scoring solve', () => {
    const rows = standings({
      teams: teams(2),
      solves: [
        solve('t1', 'a', 100, 2), solve('t1', 'b', 100, 20), // last solve at minute 20
        solve('t2', 'a', 150, 4), solve('t2', 'b', 50, 12), //   last solve at minute 12  -> better
      ],
    })
    expect(rows.map((r) => [r.teamId, r.score])).toEqual([['t2', 200], ['t1', 200]])
    expect(rows[0].lastSolveElapsedSec).toBe(12 * 60)
  })

  it('the tie-break time is the LAST solve, not the first', () => {
    const rows = standings({
      teams: teams(2),
      solves: [
        solve('t1', 'a', 100, 1), solve('t1', 'b', 100, 29), // quick start, late finish
        solve('t2', 'a', 100, 10), solve('t2', 'b', 100, 11),
      ],
    })
    expect(rows[0].teamId).toBe('t2')
  })

  it('then by fewer hints used', () => {
    const rows = standings({
      teams: teams(2),
      solves: [solve('t1', 'a', 100, 10), solve('t2', 'a', 100, 10)], // identical score and time
      hints: [{ team_id: 't1', challenge_id: 'b', level: 1 }, { team_id: 't1', challenge_id: 'b', level: 2 }, { team_id: 't2', challenge_id: 'c', level: 1 }],
    })
    expect(rows.map((r) => r.teamId)).toEqual(['t2', 't1'])
    expect(rows.map((r) => r.hintsUsed)).toEqual([1, 2])
    expect(rows.map((r) => r.rank)).toEqual([1, 2]) // hints differ -> distinct ranks
  })

  it('teams without solves rank below teams with the same score that did solve', () => {
    const rows = standings({
      teams: teams(3),
      solves: [solve('t3', 'a', 100, 5)],
      adjustments: [{ team_id: 't1', delta: 100, elapsed_sec: 30 }], // 100 points but no solve
    })
    expect(rows.map((r) => r.teamId)).toEqual(['t3', 't1', 't2'])
  })

  it('manual adjustments change the score, never the tie-break time', () => {
    const rows = standings({
      teams: teams(2),
      solves: [solve('t1', 'a', 100, 5)],
      adjustments: [{ team_id: 't1', delta: -30, elapsed_sec: 600 }, { team_id: 't2', delta: 50, elapsed_sec: 600 }],
    })
    expect(rows.find((r) => r.teamId === 't1')).toMatchObject({ score: 70, solveCount: 1 })
    expect(rows.find((r) => r.teamId === 't2')).toMatchObject({ score: 50, solveCount: 0, lastSolveAt: null })
  })

  it('counts solves, hints and ignores rows of unknown teams', () => {
    const rows = standings({
      teams: teams(1),
      solves: [solve('t1', 'a', 100, 5), solve('t1', 'b', 200, 6), solve('ghost', 'a', 999, 1)],
      hints: [{ team_id: 'ghost', challenge_id: 'a', level: 1 }],
    })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ score: 300, solveCount: 2, hintsUsed: 0 })
  })
})

describe('standings: first blood', () => {
  it('goes to the earliest solver of each challenge', () => {
    const rows = standings({
      teams: teams(3),
      solves: [solve('t1', 'a', 100, 9), solve('t2', 'a', 100, 4), solve('t3', 'b', 100, 7), solve('t1', 'b', 100, 8)],
    })
    const fb = Object.fromEntries(rows.map((r) => [r.teamId, [...r.firstBloods].sort()]))
    // challenge a: t2 at minute 4 beats t1 at minute 9. challenge b: t3 at minute 7 beats t1 at minute 8.
    expect(fb).toEqual({ t1: [], t2: ['a'], t3: ['b'] })
  })
})

describe('standings: frozen view', () => {
  it('ignores anything at or after the cutoff', () => {
    const input = {
      teams: teams(2),
      solves: [solve('t1', 'a', 100, 10), solve('t2', 'a', 300, 26), solve('t2', 'b', 100, 30)],
      adjustments: [{ team_id: 't1', delta: 500, elapsed_sec: 27 * 60 }],
    }
    const live = standings(input)
    expect(live.map((r) => [r.teamId, r.score])).toEqual([['t1', 600], ['t2', 400]]) // t1's +500 adjustment counts live
    const frozen = standings({ ...input, cutoffElapsedSec: 25 * 60 })
    expect(frozen.map((r) => [r.teamId, r.score])).toEqual([['t1', 100], ['t2', 0]])
    expect(frozen.find((r) => r.teamId === 't1')!.firstBloods).toEqual(['a'])
  })
})

describe('standings: ranks and marks', () => {
  it('18 distinct teams get exactly the specified marks', () => {
    const rows = standings({
      teams: teams(18),
      solves: teams(18).map((t, i) => solve(t.id, 'a', 1000 - i * 10, 5)), // t1 best ... t18 worst
    })
    expect(rows.map((r) => r.rank)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1))
    expect(rows.map((r) => r.mark)).toEqual([
      20, 20, 20, 20, 20, 20, // 1-6
      19, 19, //                 7-8
      18, 18, //                 9-10
      17, 17, //                 11-12
      16, 16, //                 13-14
      15, 15, //                 15-16
      14, 14, //                 17-18
    ])
  })

  it('tied teams (same score AND same last-solve time) share the better mark', () => {
    // t1..t5 distinct; t6 and t7 identical on score and time -> both get rank-6's mark (20), t8 gets 19
    const rows = standings({
      teams: teams(8),
      solves: [
        ...[1, 2, 3, 4, 5].map((n) => solve(`t${n}`, 'a', 1000 - n * 10, 5)),
        solve('t6', 'a', 500, 7),
        solve('t7', 'a', 500, 7),
        solve('t8', 'a', 100, 5),
      ],
      hints: [{ team_id: 't7', challenge_id: 'x', level: 1 }], // t7 used a hint -> ranked 7th, but still tied for marks
    })
    const byTeam = Object.fromEntries(rows.map((r) => [r.teamId, r]))
    expect(byTeam.t6).toMatchObject({ rank: 6, mark: 20 })
    expect(byTeam.t7).toMatchObject({ rank: 7, mark: 20 }) // would be 19 without the tie rule
    expect(byTeam.t8).toMatchObject({ rank: 8, mark: 19 })
  })

  it('teams identical on score, time and hints share a rank (1, 2, 2, 4)', () => {
    const rows = standings({
      teams: teams(4),
      solves: [solve('t1', 'a', 300, 5), solve('t2', 'a', 200, 6), solve('t3', 'a', 200, 6), solve('t4', 'a', 100, 5)],
    })
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 2, 4])
  })

  it('a tie group straddling a band boundary takes the better mark', () => {
    const rows = standings({
      teams: teams(9),
      solves: [
        ...[1, 2, 3, 4, 5].map((n) => solve(`t${n}`, 'a', 1000 - n * 10, 5)),
        solve('t6', 'a', 400, 9), solve('t7', 'a', 400, 9), solve('t8', 'a', 400, 9), // rank 6,7,8 tied
        solve('t9', 'a', 100, 5),
      ],
    })
    expect(rows.filter((r) => ['t6', 't7', 't8'].includes(r.teamId)).map((r) => r.mark)).toEqual([20, 20, 20])
    expect(rows.find((r) => r.teamId === 't9')).toMatchObject({ rank: 9, mark: 18 })
  })

  it('all-zero teams share one mark group', () => {
    const rows = standings({ teams: teams(8) })
    expect(rows.every((r) => r.mark === 20)).toBe(true) // all tied at rank 1
    expect(rows.every((r) => r.rank === 1)).toBe(true)
  })
})
