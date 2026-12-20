import type { Phase } from './timer'
import type { PublicCard, PublicDetail } from './types'

/** Shapes of the JSON the API sends to the browser. Types only - no runtime code, safe in client bundles. */

export interface TimerPayload {
  phase: Phase
  durationMs: number
  elapsedMs: number
  remainingMs: number
  frozen: boolean
  /** Server clock when this was computed; the browser counts down from remainingMs, never from its own clock. */
  serverNow: number
}

export interface CardPayload extends PublicCard {
  solved: boolean
  pointsAwarded: number | null
  hintLevel: number
  /** Percent of base points this challenge can still earn (100 / 85 / 50 / 10). */
  capPercent: number
  /** Points it would score if solved right now. */
  worth: number
}

export interface TeamStatePayload {
  timer: TimerPayload
  team: {
    name: string
    score: number
    /** null if the team is not on the board */
    rank: number | null
    /** true while the public board is frozen: the rank shown is the frozen one */
    rankFrozen: boolean
    solved: number
    total: number
    hintsUsed: number
    teamCount: number
  }
  /** null until the event is running (and while paused) */
  challenges: CardPayload[] | null
}

export interface NextHintInfo {
  level: number
  capPercent: number
  worthAfter: number
  revealsAnswer: boolean
}

export interface ChallengeStatePayload {
  solved: boolean
  pointsAwarded: number | null
  hintLevel: number
  /** Cap percent for hint 1, 2 and 3 (e.g. [85, 50, 10]) */
  hintCaps: number[]
  capPercent: number
  worth: number
  unlockedHints: string[]
  nextHint: NextHintInfo | null
  wrong: number
  maxWrong: number
  attemptsLeft: number
  cooldownMs: number
  locked: boolean
}

export interface ChallengeDetailPayload {
  timer: TimerPayload
  teamName: string
  available: boolean
  challenge: PublicDetail | null
  state: ChallengeStatePayload | null
}

export type SubmitResponse =
  | { result: 'correct'; points: number; hintLevel: number }
  | { result: 'wrong'; attemptsLeft: number; cooldownMs: number }

export type StageOneResponse =
  | { result: 'correct'; stageTwoData: string }
  | { result: 'wrong' }

export interface HintResponse {
  level: number
  hint: string
}

export interface LeaderboardRow {
  rank: number
  name: string
  score: number
  solves: number
  lastSolveElapsedSec: number | null
  /** orders (1-10) of the challenges this team solved first */
  firstBloods: number[]
}

export interface LeaderboardPayload {
  timer: TimerPayload
  rows: LeaderboardRow[]
  challengeCount: number
  frozen: boolean
  final: boolean
}

// ---- admin ----

export interface AdminTeamRow {
  id: string
  name: string
  members: string[]
  registeredMembers?: { fullName: string; usn: string; isLeader: boolean }[]
  createdAt?: string
  sessionActive?: boolean
  emergencyFlag?: boolean
  emergencyFlagCreatedAt?: string | null
  emergencyFlagClearedAt?: string | null
  score: number
  solves: number
  hintsUsed: number
  rank: number
  mark: number
  lastSolveAt: string | null
  lastSolveElapsedSec: number | null
  firstBloods: number[]
  blur: number
  hidden: number
  lastFocusAt: string | null
  incidents?: { id: string; category: string; route: string; occurredAt: string; recoveredAt: string | null; signals: string[] }[]
  /** challenge id -> { hint level unlocked, solved } */
  progress: Record<string, { hintLevel: number; solved: boolean }>
}

export interface AdminOverview {
  timer: TimerPayload
  event: {
    status: string
    durationSec: number
    freezeMinutes: number
    startedAt: string | null
  }
  challenges: { id: string; order: number; title: string; points: number }[]
  teams: AdminTeamRow[]
  submissions: { id: number; team: string; challengeOrder: number | null; raw: string; correct: boolean; at: string }[]
  focusFeed: { id: number; team: string; type: string; at: string }[]
  adjustments: { id: number; team: string; delta: number; reason: string; at: string }[]
  incidents: {
    id: string
    teamId: string
    team: string
    category: string
    route: string
    occurredAt: string
    recoveredAt: string | null
    signals: string[]
    members: { fullName: string; usn: string; isLeader: boolean }[]
  }[]
}

export interface ApiErrorBody {
  error: { code: string; message: string; [extra: string]: unknown }
}
