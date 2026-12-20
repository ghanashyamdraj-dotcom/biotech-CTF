/** Shared types. Nothing in this file contains any secret data. */

export type MatchMode = 'text' | 'sequence' | 'number' | 'exact'
export type Difficulty = 'Easy' | 'Medium' | 'Hard'

export interface Tolerance {
  /** Accept answers within +/- this amount. */
  abs?: number
  /** Accept answers within this fraction of the correct value (0.01 = 1 %). */
  rel?: number
}

/**
 * One alternative version of a challenge. Title, points, difficulty, order, match mode and attempt limit are shared;
 * only what the team reads and what counts as correct differs. Leave `story` out to reuse the challenge's own story.
 */
export interface ChallengeVariant {
  story?: string | string[]
  /** Required whenever the challenge itself has `data`: a variant must bring its own numbers/sequences. */
  data?: string | string[]
  image?: string
  answers: string[]
  /** Secret first-stage answers; never sent to the browser. */
  stageOneAnswers?: string[]
  /** Secret second-stage prompt; released only after Stage 1 is validated. */
  stageTwoData?: string
  tolerance?: Tolerance
  hints: [string, string, string]
}

/** The shape of one entry in content/challenges.ts */
export interface Challenge {
  id: string
  order: number
  title: string
  domain: string
  difficulty: Difficulty
  points: number
  /**
   * Markdown (**bold**, *italic*, `code`, "- " lists). Keep it to 1-2 lines of story + the question.
   * Either one string, or a list of lines (easier for multi-line text; use "" for a blank line).
   */
  story: string | string[]
  /** Optional monospace block with a copy button (sequences, tables...). One string, or a list of lines. */
  data?: string | string[]
  /** Optional in-page illustration, stored under public/. */
  image?: string
  /** Optional safe reference panel (for example, the codon table). */
  referenceTitle?: string
  referenceContent?: string
  /** Optional downloads, as URLs under /files/ (put the file in public/files/). */
  files?: string[]
  match: MatchMode
  /** Correct answer plus every accepted alias. */
  answers: string[]
  /** Secret Stage 1 answers and Stage 2 content for a gated multi-stage question. */
  stageOneAnswers?: string[]
  stageTwoData?: string
  tolerance?: Tolerance
  /** Exactly three hints. Hint 3 reveals the answer. */
  hints: [string, string, string]
  /** Optional: override the global wrong-attempt limit for this challenge only. */
  maxWrongAttempts?: number
  /**
   * Optional extra versions. The challenge's own story/data/answers/hints are version 1; each entry here is another version.
   * Every team is given exactly ONE version of this challenge (see lib/variants.ts for who gets which).
   */
  variants?: ChallengeVariant[]
}

/** What a browser may see about a challenge card (no story, no answers). */
export interface PublicCard {
  id: string
  order: number
  title: string
  domain: string
  difficulty: Difficulty
  points: number
}

/** What a browser may see once the event is running. Still no answers, hints or tolerance. */
export interface PublicDetail extends PublicCard {
  story: string
  data: string | null
  image: string | null
  referenceTitle: string | null
  referenceContent: string | null
  /** Only indicates that a gated second stage exists; its content remains secret until validated. */
  hasStageTwo: boolean
  files: string[]
  match: MatchMode
  formatHint: string
  maxWrongAttempts: number
}

export type EventStatus = 'not_started' | 'running' | 'paused' | 'ended'

// ---- Database rows (as returned by Supabase) ----

export interface EventRow {
  id: number
  status: EventStatus
  started_at: string | null
  duration_sec: number
  paused_at: string | null
  total_paused_sec: number
  freeze_minutes: number
  ended_at: string | null
}

export interface TeamMemberRow {
  id: string
  team_id: string
  full_name: string
  normalized_full_name: string
  usn: string
  normalized_usn: string
  is_leader: boolean
  created_at: string
}

export interface CompetitionIncidentRow {
  id: string
  team_id: string
  session_id: string
  category: 'fullscreen_exit' | 'tab_hidden' | 'window_blur' | 'viewport_resize_suspected'
  route: string
  signals: string[]
  occurred_at: string
  recovered_at: string | null
  recovery_route: string | null
}

export interface TeamEmergencyFlagRow {
  team_id: string
  is_active: boolean
  created_at: string
  cleared_at: string | null
  cleared_by_admin_id: string | null
}

export interface TeamRow {
  id: string
  name: string
  normalized_name: string
  /** Legacy column retained only for migration compatibility; never used for team access. */
  code?: string | null
  members: string[]
  created_at: string
  active_session_id: string | null
  session_expires_at: string | null
  session_last_seen_at: string | null
}

export interface SolveRow {
  team_id: string
  challenge_id: string
  base_points: number
  hint_level: number
  points_awarded: number
  solved_at: string
  elapsed_sec: number
}

export interface HintRow {
  team_id: string
  challenge_id: string
  level: number
  unlocked_at: string
}

export interface SubmissionRow {
  id: number
  team_id: string
  challenge_id: string
  raw_value: string
  correct: boolean
  created_at: string
}

export interface FocusRow {
  id: number
  team_id: string
  type: 'blur' | 'hidden'
  created_at: string
}

export interface AdjustmentRow {
  id: number
  team_id: string
  delta: number
  reason: string
  elapsed_sec: number
  created_at: string
}
