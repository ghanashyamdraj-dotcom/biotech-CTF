import Link from 'next/link'
import type { ReactNode } from 'react'
import { HINT_PERCENT, MARK_BANDS, MAX_WRONG_ATTEMPTS, WRONG_COOLDOWN_SEC } from '@/config/rules'
import { allChallenges, totalPoints } from '@/lib/server/content'

export const metadata = { title: 'Rules - Breach at Lab 7' }

const HINT_ROWS = ['No hints', 'Hint 1', 'Hint 2', 'Hint 3 - reveals the answer']

function Section({ title, children, tone = '' }: { title: string; children: ReactNode; tone?: string }) {
  return (
    <section className={`panel p-6 ${tone}`}>
      <h2 className="panel-title mb-3 !text-base">{title}</h2>
      <div className="space-y-3 text-[1.18rem] leading-snug">{children}</div>
    </section>
  )
}

export default function RulesPage() {
  const flags = allChallenges().length
  const total = totalPoints()
  let from = 1
  const markRows = MARK_BANDS.map((b) => {
    const label = b.upTo === Infinity ? `${from}+` : b.upTo === from ? `${from}` : `${from}-${b.upTo}`
    from = b.upTo + 1
    return { label, mark: b.mark }
  })

  return (
    <main className="mx-auto max-w-[1500px] px-8 py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="panel-title">Briefing</p>
          <h1 className="glow font-mono text-5xl font-black uppercase tracking-tight text-accent">Mission rules</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/" className="btn btn-sm">
            Home
          </Link>
          <Link href="/leaderboard" className="btn btn-sm">
            Leaderboard
          </Link>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="The mission">
          <p>
            Lab 7 was breached. Recover all <strong className="text-accent">{flags} flags</strong> hidden in its experiments - worth{' '}
            <strong className="text-accent">{total.toLocaleString()} points</strong> in total.
          </p>
          <p className="text-dim">Teams of 4 · one laptop per team · one live clock, kept by the server.</p>
          <ol className="font-mono text-base text-dim">
            <li>
              <span className="text-accent">10 min</span> &nbsp;briefing (this page)
            </li>
            <li>
              <span className="text-accent">30 min</span> &nbsp;timed challenge
            </li>
            <li>
              <span className="text-accent">then</span> &nbsp;&nbsp;final standings are revealed
            </li>
          </ol>
        </Section>

        <Section title="Scoring - the hint trade-off">
          <table className="w-full font-mono text-lg">
            <thead>
              <tr className="text-left text-sm uppercase tracking-widest text-dim">
                <th className="pb-1 font-normal">Hints unlocked</th>
                <th className="pb-1 text-right font-normal">Points awarded</th>
              </tr>
            </thead>
            <tbody>
              {HINT_ROWS.map((label, level) => (
                <tr key={label} className="border-t border-line">
                  <td className="py-1.5">{label}</td>
                  <td className={`py-1.5 text-right text-2xl font-bold ${level === 0 ? 'text-accent' : level === 3 ? 'text-danger' : 'text-amber'}`}>
                    {HINT_PERCENT[level]}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-base text-dim">
            Unlocking a hint is <strong className="text-fg">permanent</strong> and asks you to confirm first. When you solve a challenge, you are paid for the
            highest hint you unlocked on it.
          </p>
        </Section>

        <Section title="Ranking and tie-breaks">
          <ol className="list-inside list-decimal space-y-1">
            <li>
              <strong>Total points</strong>, highest first
            </li>
            <li>
              <strong>Earlier</strong> time of your last scoring solve
            </li>
            <li>
              <strong>Fewer</strong> hints used overall
            </li>
          </ol>
          <p className="text-base text-dim">
            The leaderboard <strong className="text-amber">freezes in the last minutes</strong>. Final standings are revealed when the organizer closes the event.
          </p>
        </Section>

        <Section title="Attempts and cooldown">
          <p>
            A wrong answer starts a <strong className="text-amber">{WRONG_COOLDOWN_SEC}-second cooldown</strong> on that challenge.
          </p>
          <p>
            You get <strong className="text-amber">{MAX_WRONG_ATTEMPTS} wrong answers</strong> per challenge. Think before you submit.
          </p>
          <p className="text-base text-dim">Every submission is logged. Each challenge can be solved once per team.</p>
        </Section>

        <Section title="No AI tools" tone="!border-danger/70 shadow-[0_0_40px_-12px_rgba(255,92,112,0.55)]">
          <p className="text-2xl font-bold text-danger">No chatbots. No AI search. No code assistants.</p>
          <p>Invigilators are in the room and will enforce this.</p>
          <p className="text-base text-dim">
            For the invigilators&apos; benefit, the platform quietly logs when a team&apos;s tab is hidden or its window loses focus (a count and timestamps).
            It never changes a score by itself - it is only a signal for a human to look at.
          </p>
        </Section>

        <Section title="How to write answers">
          <ul className="space-y-1 text-lg">
            <li>
              <strong className="text-accent">Text</strong> - not case-sensitive; spaces at the ends don&apos;t matter.
            </li>
            <li>
              <strong className="text-accent">Sequences</strong> - letters only; case, spaces and 5&apos;/3&apos; marks are ignored.
            </li>
            <li>
              <strong className="text-accent">Numbers</strong> - plain (1250), with commas, or scientific (1.25e3, 1.25x10^3). Some allow a tolerance.
            </li>
            <li>
              <strong className="text-accent">Codes</strong> - exactly as asked, case-sensitive.
            </li>
          </ul>
          <p className="text-base text-dim">
            You may wrap any answer as <code className="font-mono text-accent">BIO&#123;your answer&#125;</code>; it is accepted either way.
          </p>
        </Section>

        <Section title="Lab marks (out of 20)">
          <div className="grid grid-cols-2 gap-x-8 font-mono text-lg sm:grid-cols-4">
            {markRows.map((r) => (
              <div key={r.label} className="flex items-baseline justify-between border-b border-line py-1">
                <span className="text-dim">rank {r.label}</span>
                <span className="text-xl font-bold text-accent">{r.mark}</span>
              </div>
            ))}
          </div>
          <p className="text-base text-dim">Teams tied on score and time share the better mark.</p>
        </Section>

        <Section title="Good to know">
          <ul className="list-inside list-disc space-y-1 text-lg">
            <li>Stay on the challenge pages - one active browser session per registered team.</li>
            <li>If the page says it cannot reach the server, keep it open: it retries by itself.</li>
            <li>Stuck, or something looks wrong? Raise your hand - do not refresh in a panic, your progress is saved.</li>
          </ul>
        </Section>
      </div>
    </main>
  )
}
