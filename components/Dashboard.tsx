'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import type { CardPayload, TeamStatePayload } from '@/lib/api-types'
import { Countdown, PhaseChip } from './Countdown'
import { effectivePhase, usePoll, useRemainingMs } from './hooks'
import { CheckIcon } from './icons'
import { TopBar } from './TopBar'

const DIFFICULTY_TONE = { Easy: 'chip-green', Medium: 'chip-amber', Hard: 'chip-red' } as const

function ChallengeCard({ c }: { c: CardPayload }) {
  return (
    <Link
      href={`/play/${c.id}`}
      className={`panel group block p-4 transition duration-150 hover:-translate-y-0.5 hover:border-accent ${c.solved ? 'border-accent/60 bg-accent/[0.04]' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className={`font-mono text-3xl font-black leading-none ${c.solved ? 'text-accent' : 'text-line2 group-hover:text-accent'}`}>
          {String(c.order).padStart(2, '0')}
        </span>
        {c.solved ? (
          <span className="chip chip-green">
            <CheckIcon /> solved
          </span>
        ) : (
          <span className={`chip ${DIFFICULTY_TONE[c.difficulty]}`}>{c.difficulty}</span>
        )}
      </div>
      <h3 className="mt-2 font-mono text-[1.02rem] font-bold leading-tight">{c.title}</h3>
      <p className="text-[0.85rem] text-dim">{c.domain}</p>
      <div className="mt-3 flex items-end justify-between gap-2">
        {c.solved ? (
          <span className="font-mono text-2xl font-bold text-accent">+{c.pointsAwarded}</span>
        ) : (
          <span className="font-mono text-2xl font-bold">
            {c.worth}
            <span className="ml-1 text-sm font-normal text-dim">pts</span>
          </span>
        )}
        {c.hintLevel > 0 && (
          <span className="chip chip-amber" title="Highest hint unlocked on this challenge">
            hint {c.hintLevel} · cap {c.capPercent}%
          </span>
        )}
      </div>
    </Link>
  )
}

function Notice({ title, children, tone = 'text-accent' }: { title: string; children: React.ReactNode; tone?: string }) {
  return (
    <div className="panel mt-6 flex flex-col items-center gap-3 px-6 py-14 text-center">
      <p className="panel-title">Status</p>
      <h2 className={`cursor font-mono text-4xl font-black uppercase ${tone}`}>{title}</h2>
      <div className="max-w-xl text-lg text-dim">{children}</div>
    </div>
  )
}

export function Dashboard() {
  const router = useRouter()
  const { data, error, receivedAt } = usePoll<TeamStatePayload>('/api/state')
  const remaining = useRemainingMs(data?.timer, receivedAt)
  const phase = effectivePhase(data?.timer, remaining)

  useEffect(() => {
    if (error?.status === 401) router.replace('/')
  }, [error, router])

  const team = data?.team
  const cards = data?.challenges ?? null

  return (
    <>
      <TopBar teamName={team?.name} />
      <main className="mx-auto max-w-[1500px] px-6 py-5">
        {error && error.status !== 401 && (
          <p role="status" className="mb-4 rounded border border-amber/60 bg-amber/10 px-4 py-2 font-mono text-sm text-amber">
            Connection problem - retrying. {error.message}
          </p>
        )}

        {!data || !team ? (
          <p className="cursor py-24 text-center font-mono text-2xl text-dim">Connecting to Lab 7</p>
        ) : (
          <>
            <section className="grid gap-4 lg:grid-cols-[1.5fr_1fr_1fr]">
              <div className="panel flex items-center justify-between gap-4 p-5">
                <div>
                  <p className="panel-title mb-2">Time remaining</p>
                  <Countdown timer={data.timer} receivedAt={receivedAt} className="text-[clamp(3.6rem,7vw,6.2rem)]" />
                </div>
                <PhaseChip phase={phase} />
              </div>

              <div className="panel p-5">
                <p className="panel-title mb-2">Team score</p>
                <p className="glow font-mono text-[clamp(3rem,5vw,4.4rem)] font-black leading-none tabular-nums text-accent">{team.score}</p>
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded bg-line">
                    <div className="h-full bg-accent" style={{ width: `${(team.solved / Math.max(team.total, 1)) * 100}%` }} />
                  </div>
                  <span className="font-mono text-sm text-dim">
                    {team.solved}/{team.total} flags
                  </span>
                </div>
              </div>

              <div className="panel p-5">
                <p className="panel-title mb-2">Rank</p>
                <p className="font-mono text-[clamp(3rem,5vw,4.4rem)] font-black leading-none tabular-nums">
                  {team.rank === null ? '-' : `#${team.rank}`}
                  <span className="ml-2 text-xl font-normal text-dim">of {team.teamCount}</span>
                </p>
                <p className="mt-3 font-mono text-sm text-dim">
                  {team.rankFrozen && phase !== 'ended' ? <span className="text-amber">board frozen · </span> : null}
                  hints used: {team.hintsUsed}
                </p>
              </div>
            </section>

            {phase === 'expired' && (
              <p className="mt-5 rounded border border-amber/60 bg-amber/10 px-4 py-3 text-center font-mono text-lg font-bold uppercase tracking-wider text-amber">
                Time is up - submissions are closed. Final results come when the organizer ends the event.
              </p>
            )}
            {phase === 'ended' && (
              <p className="mt-5 rounded border border-cyan/60 bg-cyan/10 px-4 py-3 text-center font-mono text-lg font-bold uppercase tracking-wider text-cyan">
                Event ended - read-only. <Link href="/leaderboard" className="underline">See the final standings</Link>
              </p>
            )}

            {cards ? (
              <section className="mt-6">
                <h2 className="panel-title mb-3">Flags to recover</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                  {cards.map((c) => (
                    <ChallengeCard key={c.id} c={c} />
                  ))}
                </div>
              </section>
            ) : phase === 'paused' ? (
              <Notice title="Event paused" tone="text-amber">
                The clock is stopped and the challenges are hidden. Stay where you are - the organizer will resume shortly.
              </Notice>
            ) : (
              <Notice title="Waiting for organizer">
                The mission begins when the clock starts. Keep this page open - it unlocks by itself.{' '}
                <Link href="/rules" className="text-cyan underline">
                  Read the rules
                </Link>{' '}
                while you wait.
              </Notice>
            )}
          </>
        )}
      </main>
    </>
  )
}
