import Link from 'next/link'
import { LoginForm } from '@/components/LoginForm'
import { LogoutButton } from '@/components/LogoutButton'
import { currentTeamId } from '@/lib/server/session-next'

export default async function Landing() {
  let signedIn = false
  try {
    signedIn = (await currentTeamId()) !== null
  } catch {
    // SESSION_SECRET not configured yet: just show the normal login form (the login call will explain what is missing)
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center gap-10 px-6 py-10 lg:flex-row lg:items-center lg:gap-14">
      <section className="rise flex-1">
        <div className="mb-5 flex flex-wrap gap-2">
          <span className="chip chip-green">Biotechnology CTF</span>
          <span className="chip">30 minutes</span>
          <span className="chip">10 flags</span>
          <span className="chip">teams of 4</span>
        </div>

        <h1 className="glow font-mono text-[clamp(2.6rem,6.2vw,5.2rem)] font-black uppercase leading-[0.95] tracking-tight text-accent">
          Breach
          <br />
          at Lab 7
        </h1>

        <div className="panel mt-8 p-5 font-mono text-[0.95rem] leading-relaxed text-dim">
          <p>
            <span className="text-danger">&gt; ALERT 02:14:07</span> intrusion detected in Lab 7
          </p>
          <p>&gt; freezer logs ........ <span className="text-amber">scrambled</span></p>
          <p>&gt; sequencing archive .. <span className="text-amber">tampered</span></p>
          <p>&gt; reagent inventory ... <span className="text-amber">corrupted</span></p>
          <p>
            &gt; <span className="text-fg">10 flags hidden across the lab&apos;s experiments</span>
          </p>
          <p className="cursor text-accent">&gt; recover them before the clock runs out</p>
        </div>

        <p className="mt-6 max-w-2xl text-xl leading-relaxed text-fg/90">
          Overnight, someone broke into the systems of Research Lab 7 and left ten flags buried in its experiments. Your team is the response unit:
          decode the evidence, run the numbers, trace the mutation, and recover every flag before time runs out.
        </p>
      </section>

      <aside className="rise w-full lg:w-[26rem]" style={{ animationDelay: '0.08s' }}>
        <div className="panel p-7">
          <h2 className="panel-title mb-5">Team login</h2>
          {signedIn ? (
            <div className="space-y-3">
              <p className="text-lg">You are already logged in on this laptop.</p>
              <Link href="/play" className="btn btn-primary w-full py-3 text-base">
                Continue to the mission
              </Link>
              <LogoutButton />
            </div>
          ) : (
            <>
              <LoginForm />
              <p className="mt-2 text-center text-sm text-dim">Your team code is on the slip your organizer handed out.</p>
            </>
          )}
        </div>
        <nav className="mt-5 flex flex-wrap justify-center gap-3 text-sm">
          <Link href="/rules" className="btn btn-sm">
            Rules
          </Link>
          <Link href="/leaderboard" className="btn btn-sm">
            Leaderboard
          </Link>
          <Link href="/admin" className="btn btn-sm opacity-60 hover:opacity-100">
            Organizer
          </Link>
        </nav>
      </aside>
    </main>
  )
}
