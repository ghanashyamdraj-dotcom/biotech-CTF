'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { LeaderboardPayload } from '@/lib/api-types'
import { mmss } from '@/lib/format'
import { Countdown } from './Countdown'
import { effectivePhase, usePoll, useRemainingMs } from './hooks'
import { DropIcon } from './icons'

const GRID = 'lb-grid'

/**
 * The big-screen view. Every size is derived from the screen height (--u), so up to ~20 teams fit on a
 * 1366x768 laptop and it simply gets bigger on a full-HD projector.
 */
export function Leaderboard() {
  const { data, error, receivedAt } = usePoll<LeaderboardPayload>('/api/leaderboard')
  const remaining = useRemainingMs(data?.timer, receivedAt)
  const phase = effectivePhase(data?.timer, remaining)
  const [updated, setUpdated] = useState<string>('')

  useEffect(() => {
    if (data) setUpdated(new Date().toLocaleTimeString())
  }, [data])

  const rows = data?.rows ?? []
  const rowCount = Math.max(rows.length, 8)

  return (
    <main
      className="flex h-screen flex-col overflow-hidden px-[2.2vw] pb-2 pt-3"
      style={{
        ['--rows' as string]: rowCount,
        // text size of one row: the free height (screen minus header, column titles and footer) shared by the rows
        ['--u' as string]: 'clamp(13px, calc((100vh - 10.5rem) / var(--rows) * 0.58), 40px)',
      }}
    >
      <header className="flex items-center gap-6 pb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.3em] text-dim">Breach at Lab 7</p>
            <Link href="/play" className="btn btn-sm">
              BACK TO FLAGS
            </Link>
          </div>
          <h1 className="glow font-mono text-[clamp(1.6rem,4.2vh,3rem)] font-black uppercase leading-none text-accent">Live standings</h1>
        </div>

        <div className="flex-1 text-center">
          {data?.final ? (
            <span className="inline-block rounded border border-accent bg-accent/10 px-5 py-1.5 font-mono text-[clamp(1rem,2.4vh,1.6rem)] font-bold uppercase tracking-[0.25em] text-accent">
              Final results
            </span>
          ) : data?.frozen ? (
            <span className="inline-block animate-pulse rounded border border-amber bg-amber/10 px-5 py-1.5 font-mono text-[clamp(1rem,2.4vh,1.6rem)] font-bold uppercase tracking-[0.2em] text-amber">
              Leaderboard frozen
            </span>
          ) : phase === 'not_started' ? (
            <span className="font-mono text-[clamp(1rem,2.4vh,1.6rem)] uppercase tracking-[0.25em] text-dim">Waiting for the organizer to start</span>
          ) : phase === 'paused' ? (
            <span className="font-mono text-[clamp(1rem,2.4vh,1.6rem)] font-bold uppercase tracking-[0.25em] text-amber">Event paused</span>
          ) : null}
        </div>

        <div className="text-right">
          <p className="font-mono text-[0.72rem] uppercase tracking-[0.3em] text-dim">{phase === 'ended' ? 'Event ended' : 'Time remaining'}</p>
          <Countdown timer={data?.timer ?? null} receivedAt={receivedAt} className="text-[clamp(2.2rem,6.4vh,4.4rem)]" />
        </div>
      </header>

      <div className={`${GRID} whitespace-nowrap border-b border-line2 py-1 font-mono text-[0.7rem] uppercase tracking-[0.16em] text-dim`}>
        <span>Rank</span>
        <span>Team</span>
        <span className="text-right">Score</span>
        <span className="text-center">Flags</span>
        <span className="text-center">Last solve</span>
        <span>First blood</span>
      </div>

      {/* the rows share the remaining height equally */}
      <div className="min-h-0 flex-1">
        <ol className="flex h-full flex-col">
          {!data ? (
            <li className="cursor py-16 text-center font-mono text-2xl text-dim">Connecting</li>
          ) : rows.length === 0 ? (
            <li className="py-16 text-center font-mono text-2xl text-dim">No teams yet.</li>
          ) : (
            rows.map((r, i) => {
              const medal = r.rank === 1 ? 'text-amber' : r.rank === 2 ? 'text-fg' : r.rank === 3 ? 'text-[#d9915b]' : 'text-dim'
              return (
                <li
                  key={r.name + i}
                  className={`${GRID} min-h-0 flex-1 border-b border-line/70 ${r.rank <= 3 && r.score > 0 ? 'bg-accent/[0.06]' : ''}`}
                  style={{ maxHeight: '4.4em', lineHeight: 1.1, fontSize: 'var(--u)' }}
                >
                  <span className={`font-mono font-black tabular-nums ${medal} ${r.rank <= 3 && r.score > 0 ? 'glow' : ''}`}>{r.rank}</span>
                  <span className="truncate font-bold">{r.name}</span>
                  <span className="text-right font-mono font-black tabular-nums text-accent">{r.score}</span>
                  <span className="text-center font-mono tabular-nums text-dim">
                    {r.solves}/{data.challengeCount}
                  </span>
                  <span className="text-center font-mono tabular-nums text-dim">{r.lastSolveElapsedSec === null ? '-' : mmss(r.lastSolveElapsedSec)}</span>
                  <span className="flex min-w-0 flex-wrap items-center gap-[0.35em] overflow-hidden">
                    {r.firstBloods.map((n) => (
                      <span key={n} className="inline-flex items-center gap-[0.15em] rounded border border-amber/50 px-[0.35em] font-mono text-[0.72em] font-bold text-amber" title={`First to solve flag ${n}`}>
                        <DropIcon />
                        {n}
                      </span>
                    ))}
                  </span>
                </li>
              )
            })
          )}
        </ol>
      </div>

      <footer className="flex items-center justify-between pt-2 font-mono text-[0.78rem] text-dim">
        <span className="flex items-center gap-2">
          <DropIcon className="text-amber" /> first blood = first team to solve a flag (number = flag #)
        </span>
        <span>
          {error ? <span className="text-amber">connection lost - retrying · </span> : null}
          updates every 5 s{updated ? ` · last ${updated}` : ''}
        </span>
      </footer>
    </main>
  )
}
