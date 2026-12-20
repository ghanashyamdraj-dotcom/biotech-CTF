import 'server-only'
import { ANSWER_MAX_LENGTH, HINT_COUNT, HINT_PERCENT, MAX_WRONG_ATTEMPTS, WRONG_COOLDOWN_SEC } from '@/config/rules'
import { checkAnswer } from '@/lib/answers'
import type { HintResponse, StageOneResponse, SubmitResponse } from '@/lib/api-types'
import { canAct, computeTimer, elapsedSec, type Phase } from '@/lib/timer'
import type { Challenge, EventRow } from '@/lib/types'
import { ApiError } from './http'
import * as store from './store'

/**
 * The two actions a team can take that change the scoreboard: submit an answer, unlock a hint.
 * The checks that need the clock live here; the checks that must be atomic live in SQL.
 * The database access is injected so the rules can be tested without a database.
 */
export interface GameDeps {
  now: () => number
  getEvent: () => Promise<EventRow>
  rpcSubmit: typeof store.rpcSubmit
  rpcUnlockHint: typeof store.rpcUnlockHint
}

export const realDeps: GameDeps = {
  now: () => Date.now(),
  getEvent: store.getEvent,
  rpcSubmit: store.rpcSubmit,
  rpcUnlockHint: store.rpcUnlockHint,
}

export function phaseMessage(phase: Phase): string {
  switch (phase) {
    case 'not_started':
      return 'The event has not started yet.'
    case 'paused':
      return 'The event is paused. Hold tight - the clock is stopped.'
    case 'expired':
      return "Time is up! The event is waiting for the organizer to close it."
    case 'ended':
      return 'The event has ended.'
    default:
      return ''
  }
}

/** Server-side gate: the event must be running and inside its time. */
async function requireRunning(deps: GameDeps) {
  const timer = computeTimer(await deps.getEvent(), deps.now())
  if (!canAct(timer)) throw new ApiError(409, 'not_running', phaseMessage(timer.phase), { phase: timer.phase })
  return timer
}

export async function submitStageOneFlow(deps: GameDeps, challenge: Challenge, rawAnswer: unknown): Promise<StageOneResponse> {
  if (!challenge.stageOneAnswers?.length || !challenge.stageTwoData) {
    throw new ApiError(404, 'no_stage_one', 'This challenge does not have a first stage.')
  }
  if (typeof rawAnswer !== 'string') throw new ApiError(400, 'bad_request', 'The Stage 1 answer must be text.')
  const answer = rawAnswer.trim()
  if (!answer) throw new ApiError(400, 'bad_request', 'Enter the three sequence IDs first.')
  if (answer.length > ANSWER_MAX_LENGTH) throw new ApiError(400, 'bad_request', `Answers are at most ${ANSWER_MAX_LENGTH} characters.`)
  await requireRunning(deps)
  const correct = checkAnswer({ match: 'text', answers: challenge.stageOneAnswers }, answer)
  return correct ? { result: 'correct', stageTwoData: challenge.stageTwoData } : { result: 'wrong' }
}

export async function submitAnswerFlow(
  deps: GameDeps,
  teamId: string,
  challenge: Challenge,
  rawAnswer: unknown,
  rawStageOneAnswer?: unknown,
): Promise<SubmitResponse> {
  if (challenge.stageOneAnswers?.length) {
    const stageOneValid = typeof rawStageOneAnswer === 'string' && checkAnswer({ match: 'text', answers: challenge.stageOneAnswers }, rawStageOneAnswer)
    if (!stageOneValid) throw new ApiError(409, 'stage_locked', 'Complete Stage 1 before submitting the final flag.')
  }
  if (typeof rawAnswer !== 'string') throw new ApiError(400, 'bad_request', 'The answer must be text.')
  const answer = rawAnswer.trim()
  if (!answer) throw new ApiError(400, 'bad_request', 'Type an answer first.')
  if (answer.length > ANSWER_MAX_LENGTH) throw new ApiError(400, 'bad_request', `Answers are at most ${ANSWER_MAX_LENGTH} characters.`)

  const timer = await requireRunning(deps)
  const correct = checkAnswer(challenge, answer)

  const result = await deps.rpcSubmit({
    p_team: teamId,
    p_challenge: challenge.id,
    p_raw: answer,
    p_correct: correct,
    p_base_points: challenge.points,
    p_percents: [...HINT_PERCENT],
    p_elapsed_sec: elapsedSec(timer),
    p_cooldown_sec: WRONG_COOLDOWN_SEC,
    p_max_wrong: challenge.maxWrongAttempts ?? MAX_WRONG_ATTEMPTS,
  })

  switch (result.status) {
    case 'correct':
      return { result: 'correct', points: result.points, hintLevel: result.hint_level }
    case 'wrong':
      return { result: 'wrong', attemptsLeft: result.attempts_left, cooldownMs: result.cooldown_ms }
    case 'cooldown':
      throw new ApiError(429, 'cooldown', 'Wait for the cooldown to finish before trying again.', {
        retryAfterMs: result.retry_in_ms,
        attemptsLeft: result.attempts_left,
      })
    case 'locked':
      throw new ApiError(403, 'locked', 'You have used all your attempts on this challenge.', { attemptsLeft: 0 })
    case 'already_solved':
      throw new ApiError(409, 'already_solved', 'Your team has already solved this challenge.')
    default:
      throw new Error('Unexpected submit result')
  }
}

export async function unlockHintFlow(deps: GameDeps, teamId: string, challenge: Challenge, level: unknown): Promise<HintResponse> {
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > HINT_COUNT) {
    throw new ApiError(400, 'bad_request', `Hint level must be 1 to ${HINT_COUNT}.`)
  }
  await requireRunning(deps)

  // The unlock is recorded FIRST; only then does the hint text leave the server.
  const result = await deps.rpcUnlockHint({ p_team: teamId, p_challenge: challenge.id, p_level: level, p_max_level: HINT_COUNT })

  switch (result.status) {
    case 'ok':
    case 'already_unlocked':
      return { level: result.level, hint: challenge.hints[level - 1] }
    case 'bad_level':
      throw new ApiError(409, 'bad_level', `Hints unlock one at a time. The next one is Hint ${result.level + 1}.`, { level: result.level })
    case 'already_solved':
      throw new ApiError(409, 'already_solved', 'Your team has already solved this challenge.')
    default:
      throw new Error('Unexpected hint result')
  }
}
