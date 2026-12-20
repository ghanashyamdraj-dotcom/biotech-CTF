'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import type { ChallengeDetailPayload, HintResponse, NextHintInfo, StageOneResponse, SubmitResponse } from '@/lib/api-types'
import { api, ClientApiError } from './api'
import { CopyButton } from './CopyButton'
import { Countdown, PhaseChip } from './Countdown'
import { effectivePhase, usePoll, useRemainingMs, useTicker } from './hooks'
import { ArrowLeftIcon, CheckIcon, DownloadIcon, LockIcon } from './icons'
import { Markdown } from './Markdown'
import { Modal } from './Modal'
import { TopBar } from './TopBar'

type Feedback = { kind: 'ok' | 'bad' | 'info'; text: string }
const DIFFICULTY_TONE = { Easy: 'chip-green', Medium: 'chip-amber', Hard: 'chip-red' } as const

export function ChallengeView({ id }: { id: string }) {
  const router = useRouter()
  const { data, error, receivedAt, refresh } = usePoll<ChallengeDetailPayload>(`/api/challenges/${id}`)
  const remaining = useRemainingMs(data?.timer, receivedAt)
  const phase = effectivePhase(data?.timer, remaining)

  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [referenceOpen, setReferenceOpen] = useState(false)
  const [stageOneAnswer, setStageOneAnswer] = useState('')
  const [stageOneAccepted, setStageOneAccepted] = useState('')
  const [stageTwoData, setStageTwoData] = useState<string | null>(null)
  const [stageOneWrong, setStageOneWrong] = useState(0)
  const [stageOneBusy, setStageOneBusy] = useState(false)
  const [stageOneFeedback, setStageOneFeedback] = useState<Feedback | null>(null)
  const [localCooldownUntil, setLocalCooldownUntil] = useState(0)
  const [confirm, setConfirm] = useState<NextHintInfo | null>(null)
  const [hintBusy, setHintBusy] = useState(false)
  const [hintError, setHintError] = useState<string | null>(null)

  useEffect(() => {
    if (error?.status === 401) router.replace('/')
  }, [error, router])

  const ch = data?.challenge ?? null
  const state = data?.state ?? null
  const stageOneStorageKey = data?.teamName ? `ctf:stage-one:${id}:${data.teamName}` : null

  useEffect(() => {
    if (!ch?.hasStageTwo || !stageOneStorageKey) {
      setStageOneAnswer('')
      setStageOneAccepted('')
      setStageOneWrong(0)
      setStageTwoData(null)
      setStageOneFeedback(null)
      return
    }
    try {
      const savedAnswer = sessionStorage.getItem(`${stageOneStorageKey}:answer`) ?? ''
      const savedData = sessionStorage.getItem(`${stageOneStorageKey}:data`)
      const savedWrong = Number(sessionStorage.getItem(`${stageOneStorageKey}:wrong`) ?? '0')
      setStageOneAnswer(savedAnswer)
      setStageOneAccepted(savedAnswer)
      setStageOneWrong(Number.isFinite(savedWrong) ? Math.min(3, Math.max(0, savedWrong)) : 0)
      setStageTwoData(savedData)
    } catch {
      setStageOneAnswer('')
      setStageOneAccepted('')
      setStageOneWrong(0)
      setStageTwoData(null)
    }
  }, [ch?.hasStageTwo, stageOneStorageKey])

  // Cooldown: the server's number (counted down from when it arrived) or our own, whichever is longer.
  const now = typeof performance === 'undefined' ? 0 : performance.now()
  const cooldownLeft = state ? Math.max(0, localCooldownUntil - now, state.cooldownMs - (now - receivedAt)) : 0
  useTicker(cooldownLeft > 0)

  const canAct = phase === 'running' && !!state && !state.solved
  const canSubmit = canAct && !state!.locked

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !answer.trim() || !canSubmit || cooldownLeft > 0) return
    setBusy(true)
    setFeedback(null)
    try {
      const r = await api<SubmitResponse>(`/api/challenges/${id}/submit`, {
        method: 'POST',
        body: { answer, ...(ch?.hasStageTwo ? { stageOneAnswer: stageOneAccepted } : {}) },
      })
      if (r.result === 'correct') {
        setAnswer('')
        setFeedback({ kind: 'ok', text: `Flag captured! +${r.points} points.` })
      } else {
        setLocalCooldownUntil(performance.now() + r.cooldownMs)
        setFeedback({
          kind: 'bad',
          text: r.attemptsLeft > 0 ? `Not it. ${r.attemptsLeft} attempt${r.attemptsLeft === 1 ? '' : 's'} left.` : 'Not it - and that was your last attempt.',
        })
      }
    } catch (err) {
      if (err instanceof ClientApiError && err.code === 'cooldown') {
        setLocalCooldownUntil(performance.now() + (Number(err.extra.retryAfterMs) || 1000))
        setFeedback({ kind: 'info', text: 'Still cooling down - try again in a moment.' })
      } else {
        setFeedback({ kind: 'bad', text: err instanceof Error ? err.message : 'Something went wrong.' })
      }
    } finally {
      setBusy(false)
      refresh()
    }
  }

  async function submitStageOne(e: FormEvent) {
    e.preventDefault()
    if (stageOneBusy || !stageOneAnswer.trim() || !canAct || state?.locked || stageOneWrong >= 3 || !ch?.hasStageTwo) return
    setStageOneBusy(true)
    setStageOneFeedback(null)
    try {
      const r = await api<StageOneResponse>(`/api/challenges/${id}/stage-one`, {
        method: 'POST',
        body: { answer: stageOneAnswer.trim() },
      })
      if (r.result === 'correct') {
        setStageOneAccepted(stageOneAnswer.trim())
        setStageTwoData(r.stageTwoData)
        setStageOneFeedback({ kind: 'ok', text: 'Stage 1 cleared. Stage 2 is now available.' })
        if (stageOneStorageKey) {
          try {
            sessionStorage.setItem(`${stageOneStorageKey}:answer`, stageOneAnswer.trim())
            sessionStorage.setItem(`${stageOneStorageKey}:data`, r.stageTwoData)
          } catch {
            // The unlocked Stage 2 remains available in the current page even if session storage is blocked.
          }
        }
      } else {
        const nextWrong = stageOneWrong + 1
        setStageOneWrong(nextWrong)
        setStageOneFeedback({
          kind: 'bad',
          text: nextWrong >= 3 ? 'Incorrect. Stage 1 attempts are exhausted.' : `Not quite. ${3 - nextWrong} Stage 1 attempt${3 - nextWrong === 1 ? '' : 's'} left.`,
        })
        if (stageOneStorageKey) {
          try { sessionStorage.setItem(`${stageOneStorageKey}:wrong`, String(nextWrong)) } catch { /* keep the current-page count */ }
        }
      }
    } catch (err) {
      setStageOneFeedback({ kind: 'bad', text: err instanceof Error ? err.message : 'Could not check Stage 1.' })
    } finally {
      setStageOneBusy(false)
    }
  }

  async function unlock() {
    if (!confirm || hintBusy) return
    setHintBusy(true)
    setHintError(null)
    try {
      await api<HintResponse>(`/api/challenges/${id}/hint`, { method: 'POST', body: { level: confirm.level } })
      setConfirm(null)
    } catch (err) {
      setHintError(err instanceof Error ? err.message : 'Could not unlock the hint.')
    } finally {
      setHintBusy(false)
      refresh()
    }
  }

  const header = (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <Link href="/play" className="btn btn-sm">
        <ArrowLeftIcon /> All flags
      </Link>
      <PhaseChip phase={phase} />
      <div className="ml-auto flex items-center gap-3">
        <span className="panel-title">Time left</span>
        <Countdown timer={data?.timer ?? null} receivedAt={receivedAt} className="text-4xl" />
      </div>
    </div>
  )

  return (
    <>
      <TopBar teamName={data?.teamName} />
      <main className="mx-auto max-w-[1500px] px-6 py-5">
        {header}
        {error && error.status !== 401 && (
          <p role="status" className="mb-4 rounded border border-amber/60 bg-amber/10 px-4 py-2 font-mono text-sm text-amber">
            Connection problem - retrying. {error.message}
          </p>
        )}

        {!data ? (
          <p className="cursor py-24 text-center font-mono text-2xl text-dim">Decrypting</p>
        ) : !data.available || !ch || !state ? (
          <div className="panel mt-6 flex flex-col items-center gap-3 px-6 py-16 text-center">
            <LockIcon className="text-5xl text-amber" />
            <h2 className="font-mono text-3xl font-black uppercase text-amber">{phase === 'paused' ? 'Event paused' : 'Locked'}</h2>
            <p className="max-w-lg text-lg text-dim">
              {phase === 'paused'
                ? 'The clock is stopped and this challenge is hidden until the organizer resumes.'
                : 'This challenge unlocks when the organizer starts the event. This page updates by itself.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[1fr_25rem]">
            {/* ------------------------------------------------ left: the puzzle */}
            <div className="space-y-5">
              <section className="panel rise p-6">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-lg font-black text-accent">FLAG {String(ch.order).padStart(2, '0')}</span>
                  <span className="chip">{ch.domain}</span>
                  <span className={`chip ${DIFFICULTY_TONE[ch.difficulty]}`}>{ch.difficulty}</span>
                  {state.solved && (
                    <span className="chip chip-green">
                      <CheckIcon /> solved
                    </span>
                  )}
                </div>
                <h1 className="font-mono text-[clamp(1.9rem,3.2vw,2.6rem)] font-black leading-tight">{ch.title}</h1>
                <Markdown text={ch.story} className="mt-4 text-[1.2rem] leading-relaxed" />
                {ch.image && (
                  <div className="mt-5 overflow-hidden rounded border border-line bg-[#07141b] p-2">
                    <img src={ch.image} alt="Pedigree diagram for this inheritance question" className="mx-auto h-auto w-full max-w-4xl" />
                  </div>
                )}
              </section>

              {(ch.data || ch.referenceContent) && (
                <section className="panel p-5">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="panel-title">{ch.data ? 'Data' : 'Reference material'}</h2>
                    <div className="flex flex-wrap items-center gap-2">
                      {ch.referenceContent && (
                        <button className="btn btn-sm" type="button" onClick={() => setReferenceOpen(true)}>
                          {ch.referenceTitle ?? 'Open reference'}
                        </button>
                      )}
                      {ch.data && <CopyButton text={ch.data} />}
                    </div>
                  </div>
                  {ch.data && (
                    <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded border border-line bg-[#050d11] p-4 font-mono text-[1.15rem] leading-relaxed text-accent">
                      {ch.data}
                    </pre>
                  )}
                </section>
              )}

              {ch.files.length > 0 && (
                <section className="panel p-5">
                  <h2 className="panel-title mb-3">Files</h2>
                  <ul className="flex flex-wrap gap-3">
                    {ch.files.map((f) => (
                      <li key={f}>
                        <a href={f} download className="btn">
                          <DownloadIcon /> {f.split('/').pop()}
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="panel p-6">
                <h2 className="panel-title mb-3">Your answer</h2>
                {state.solved ? (
                  <div className="flex flex-wrap items-center gap-4">
                    <CheckIcon className="text-5xl text-accent" />
                    <div>
                      <p className="glow font-mono text-3xl font-black text-accent">Flag captured</p>
                      <p className="text-dim">
                        +{state.pointsAwarded} points{state.hintLevel > 0 ? ` (hint ${state.hintLevel} cap)` : ' - no hints used'}.
                      </p>
                    </div>
                    <Link href="/play" className="btn btn-primary ml-auto">
                      Next flag
                    </Link>
                  </div>
                ) : ch.hasStageTwo && !stageTwoData ? (
                  <form onSubmit={submitStageOne} className="space-y-3">
                    <div className="rounded border border-amber/40 bg-amber/[0.04] p-4">
                      <h3 className="font-mono text-lg font-bold text-amber">Stage 1 — GC screening</h3>
                      <p className="mt-2 text-sm text-dim">Enter the three qualifying sequence IDs in ascending order, separated by underscores. Enter the IDs only; do not add a FLAG wrapper.</p>
                    </div>
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <input
                        className="input flex-1"
                        value={stageOneAnswer}
                        onChange={(e) => setStageOneAnswer(e.target.value)}
                        placeholder="e.g. S2_S4_S5"
                        disabled={!canSubmit || stageOneBusy || stageOneWrong >= 3}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={80}
                      />
                      <button className="btn btn-primary sm:w-52" disabled={!canSubmit || stageOneBusy || stageOneWrong >= 3 || !stageOneAnswer.trim()}>
                        {stageOneBusy ? 'Checking...' : 'Unlock Stage 2'}
                      </button>
                    </div>
                    <p className="text-sm text-dim">Stage 1 attempts remaining: {Math.max(0, 3 - stageOneWrong)} / 3</p>
                    {stageOneFeedback && (
                      <p role="status" aria-live="polite" className={`font-mono font-bold ${stageOneFeedback.kind === 'ok' ? 'text-accent' : 'text-danger'}`}>
                        {stageOneFeedback.text}
                      </p>
                    )}
                    {state.locked && <p className="font-mono text-danger">No attempts left on this challenge.</p>}
                    {phase !== 'running' && <p className="font-mono text-amber">{phase === 'ended' || phase === 'expired' ? 'Time is up - read-only.' : 'Not running.'}</p>}
                  </form>
                ) : (
                  <div className="space-y-4">
                    {ch.hasStageTwo && stageTwoData && (
                      <div className="rounded border border-accent/40 bg-accent/[0.04] p-4">
                        <h3 className="font-mono text-lg font-bold text-accent">Stage 1 cleared — Stage 2 unlocked</h3>
                        <pre className="mt-3 max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded border border-line bg-[#050d11] p-4 font-mono text-sm leading-relaxed text-accent">{stageTwoData}</pre>
                      </div>
                    )}
                    <form onSubmit={submit} className="space-y-3">
                      <div className="flex flex-col gap-3 sm:flex-row">
                        <input
                          className="input flex-1"
                          value={answer}
                          onChange={(e) => setAnswer(e.target.value)}
                          placeholder={canSubmit ? 'Type your answer' : 'Submissions are closed'}
                          disabled={!canSubmit || busy}
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          maxLength={300}
                          aria-describedby="answer-format"
                        />
                        <button className="btn btn-primary sm:w-52" disabled={!canSubmit || busy || !answer.trim() || cooldownLeft > 0}>
                          {busy ? 'Checking...' : cooldownLeft > 0 ? `Cooldown ${Math.ceil(cooldownLeft / 1000)}s` : 'Submit'}
                        </button>
                      </div>
                      {ch.formatHint && <p id="answer-format" className="text-sm text-dim">{ch.formatHint}</p>}
                      {state.locked && <p className="font-mono text-danger">No attempts left on this challenge.</p>}
                      {phase !== 'running' && <p className="font-mono text-amber">{phase === 'ended' || phase === 'expired' ? 'Time is up - read-only.' : 'Not running.'}</p>}
                    </form>
                  </div>
                )}
                <p
                  role="status"
                  aria-live="polite"
                  className={`font-mono text-lg font-bold ${state.solved ? 'sr-only' : 'mt-3 min-h-[1.6rem]'} ${
                    feedback?.kind === 'ok' ? 'text-accent' : feedback?.kind === 'bad' ? 'text-danger' : 'text-amber'
                  }`}
                >
                  {feedback?.text}
                </p>
              </section>
            </div>

            {/* ------------------------------------------------ right: points, attempts, hints */}
            <aside className="space-y-5">
              <section className="panel p-5">
                <h2 className="panel-title mb-2">{state.solved ? 'Awarded' : 'Worth right now'}</h2>
                <p className="glow font-mono text-6xl font-black leading-none tabular-nums text-accent">
                  {state.worth}
                  <span className="ml-2 text-lg font-normal text-dim">pts</span>
                </p>
                <p className="mt-2 font-mono text-sm text-dim">
                  base {ch.points} · cap {state.capPercent}%
                </p>
              </section>

              <section className="panel p-5">
                <h2 className="panel-title mb-3">Attempts</h2>
                <div className="flex items-center justify-between font-mono">
                  <span className="text-3xl font-bold tabular-nums">
                    {state.attemptsLeft}
                    <span className="text-lg font-normal text-dim"> / {state.maxWrong} left</span>
                  </span>
                  {cooldownLeft > 0 && <span className="chip chip-amber">cooldown {Math.ceil(cooldownLeft / 1000)}s</span>}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5" aria-hidden>
                  {Array.from({ length: state.maxWrong }, (_, i) => (
                    <span key={i} className={`h-2.5 w-5 rounded-sm ${i < state.wrong ? 'bg-danger' : 'bg-line2'}`} />
                  ))}
                </div>
              </section>

              <section className="panel p-5">
                <h2 className="panel-title mb-3">Hints</h2>
                <ul className="space-y-3">
                  {[1, 2, 3].map((level) => {
                    const unlocked = state.hintLevel >= level
                    const next = state.nextHint?.level === level
                    return (
                      <li key={level} className={`rounded border p-3 ${unlocked ? 'border-amber/50 bg-amber/[0.05]' : 'border-line'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold">Hint {level}</span>
                          <span className="chip chip-amber">caps at {state.hintCaps[level - 1]}%</span>
                        </div>
                        {unlocked ? (
                          <Markdown text={state.unlockedHints[level - 1]} className="mt-2 text-[1.05rem]" />
                        ) : next && canAct ? (
                          <button
                            className="btn btn-amber btn-sm mt-3 w-full"
                            onClick={() => {
                              setHintError(null)
                              setConfirm(state.nextHint)
                            }}
                          >
                            Unlock hint {level}
                            {level === 3 ? ' (reveals answer)' : ''}
                          </button>
                        ) : (
                          <p className="mt-2 flex items-center gap-2 text-sm text-dim">
                            <LockIcon /> {state.solved ? 'Not needed' : level === 3 ? 'Reveals the answer' : 'Locked'}
                          </p>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>
            </aside>
          </div>
        )}
      </main>

      {referenceOpen && ch?.referenceContent && (
        <Modal title={ch.referenceTitle ?? 'Reference'} onClose={() => setReferenceOpen(false)} actions={<button className="btn btn-primary" data-autofocus onClick={() => setReferenceOpen(false)}>Close</button>}>
          <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap rounded border border-line bg-[#050d11] p-3 font-mono text-xs leading-relaxed text-accent">{ch.referenceContent}</pre>
        </Modal>
      )}

      {confirm && state && (
        <Modal
          title={`Unlock hint ${confirm.level}?`}
          onClose={() => !hintBusy && setConfirm(null)}
          actions={
            <>
              <button className="btn" onClick={() => setConfirm(null)} disabled={hintBusy}>
                Cancel
              </button>
              <button className="btn btn-amber" data-autofocus onClick={unlock} disabled={hintBusy}>
                {hintBusy ? 'Unlocking...' : `Unlock hint ${confirm.level}`}
              </button>
            </>
          }
        >
          <p>
            Unlocking Hint {confirm.level} caps this challenge at <strong className="text-amber">{confirm.capPercent}%</strong>.
          </p>
          <p className="mt-2 font-mono text-base">
            Worth now <span className="text-accent">{state.worth}</span> → worth after <span className="text-amber">{confirm.worthAfter}</span> points.
          </p>
          {confirm.revealsAnswer && <p className="mt-2 font-bold text-danger">This hint reveals the answer.</p>}
          <p className="mt-2 text-dim">This cannot be undone.</p>
          {hintError && <p className="mt-3 font-mono text-danger">{hintError}</p>}
        </Modal>
      )}
    </>
  )
}
