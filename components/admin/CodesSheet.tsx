'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { api, ClientApiError } from '../api'

interface TeamCode {
  id: string
  name: string
  code: string
  members: string[]
}

/** Printable slips, one per team. Print it (or choose "Save as PDF" in the print dialog) and cut along the dashes. */
export function CodesSheet() {
  const [teams, setTeams] = useState<TeamCode[] | null>(null)
  const [error, setError] = useState<ClientApiError | null>(null)
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    setOrigin(window.location.origin)
    api<{ teams: TeamCode[] }>('/api/admin/teams')
      .then((r) => setTeams(r.teams))
      .catch((e) => setError(e instanceof ClientApiError ? e : new ClientApiError(0, 'error', String(e))))
  }, [])

  if (error) {
    return (
      <main className="mx-auto max-w-xl px-6 py-20 text-center">
        <p className="mb-4 font-mono text-danger">{error.status === 401 ? 'Log in as organizer first.' : error.message}</p>
        <Link href="/admin" className="btn">
          Go to the organizer console
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-[210mm] px-6 py-6 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest text-accent">Team code slips</h1>
        <button className="btn btn-primary ml-auto" onClick={() => window.print()}>
          Print / Save as PDF
        </button>
        <a href="/api/admin/codes" className="btn">
          Download CSV
        </a>
        <Link href="/admin" className="btn">
          Back
        </Link>
      </div>

      {!teams ? (
        <p className="cursor font-mono text-dim print:hidden">Loading</p>
      ) : teams.length === 0 ? (
        <p className="text-dim print:hidden">No teams yet. Create them in the organizer console (Setup tab).</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 print:gap-3">
          {teams.map((t) => (
            <article
              key={t.id}
              className="break-inside-avoid rounded-lg border-2 border-dashed border-line2 p-5 print:rounded-none print:border-black print:p-4"
            >
              <p className="font-mono text-xs uppercase tracking-[0.25em] text-dim print:text-black">Breach at Lab 7 · team code</p>
              <h2 className="mt-1 break-words text-xl font-bold print:text-black">{t.name}</h2>
              <p className="my-3 whitespace-nowrap text-center font-mono text-[1.5rem] font-black tracking-[0.06em] text-accent print:text-black">{t.code}</p>
              <p className="text-sm text-dim print:text-black">
                Log in at <strong className="text-fg print:text-black">{origin || 'the event website'}</strong>
              </p>
              <p className="mt-1 text-xs text-dim print:text-black">Keep this code private to your team.</p>
            </article>
          ))}
        </div>
      )}
    </main>
  )
}
