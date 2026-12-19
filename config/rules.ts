/**
 * Event rules in one place - everything organizers might tune lives here.
 * (Challenge text, answers and hints live in content/challenges.ts instead.)
 */

/** Percentage of a challenge's base points awarded, by number of hints unlocked (index 0..3). */
export const HINT_PERCENT: readonly number[] = [100, 85, 50, 10]

/** Hints per challenge. Hint 3 is the one that reveals the answer. */
export const HINT_COUNT = 3

export interface MarkBand {
  /** Highest rank covered by this band (use Infinity for "everyone else"). */
  upTo: number
  /** Lab mark (out of 20) for teams in this band. */
  mark: number
}

/**
 * Lab marks (out of 20) from the final rank. A team gets the mark of the first band whose
 * `upTo` is >= its rank. Tied teams (same score AND same tie-break time) share the better mark.
 */
export const MARK_BANDS: MarkBand[] = [
  { upTo: 6, mark: 20 }, //   ranks 1-6
  { upTo: 8, mark: 19 }, //   ranks 7-8
  { upTo: 10, mark: 18 }, //  ranks 9-10
  { upTo: 12, mark: 17 }, //  ranks 11-12
  { upTo: 14, mark: 16 }, //  ranks 13-14
  { upTo: 16, mark: 15 }, //  ranks 15-16
  { upTo: Infinity, mark: 14 }, // 17 and below (floor)
]

function envInt(name: string, fallback: number, min: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === '') return fallback
  const n = Number(raw)
  return Number.isFinite(n) && n >= min ? Math.floor(n) : fallback
}

/** Seconds a team must wait after a wrong answer, per challenge. (env WRONG_COOLDOWN_SEC) */
export const WRONG_COOLDOWN_SEC = envInt('WRONG_COOLDOWN_SEC', 5, 0)

/** Wrong answers allowed per challenge per team. (env MAX_WRONG_ATTEMPTS) */
export const MAX_WRONG_ATTEMPTS = envInt('MAX_WRONG_ATTEMPTS', 10, 1)

/** Failed logins allowed per IP inside the window. Generous on purpose: a whole class often shares one Wi-Fi IP. */
export const LOGIN_MAX_FAILS = envInt('LOGIN_MAX_FAILS', 30, 1)
export const LOGIN_WINDOW_SEC = envInt('LOGIN_WINDOW_SEC', 300, 1)

/** How long a team / admin login cookie stays valid. */
export const SESSION_HOURS = 12

/** Longest answer a team may submit (characters). */
export const ANSWER_MAX_LENGTH = 300
