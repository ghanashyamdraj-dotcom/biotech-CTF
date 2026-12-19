'use client'
import Link from 'next/link'
import { useState } from 'react'
import type { AdminOverview } from '@/lib/api-types'
import { api } from '../api'
import { Message, useAction } from './useAction'

interface Props {
  data: AdminOverview
  refresh: () => void
}

export function SetupTab({ data, refresh }: Props) {
  const create = useAction(refresh)
  const locks = useAction(refresh)
  const reset = useAction(refresh)
  const [names, setNames] = useState('')
  const [typed, setTyped] = useState('')
  const [details, setDetails] = useState<string[]>([])

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="panel p-5">
        <h2 className="panel-title mb-3">1 · Create teams</h2>
        <p className="mb-3 text-sm text-dim">
          Teams may self-register from the landing page. This admin tool is retained for organizer-created teams and migration support.
        </p>
        <textarea
          className="input min-h-[14rem] !font-mono text-base"
          placeholder={'Team Rocket | Asha, Ravi, Meera, Kabir\nHelix Hunters\nPCR Pirates'}
          value={names}
          onChange={(e) => setNames(e.target.value)}
          spellCheck={false}
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            className="btn btn-primary"
            disabled={create.busy || !names.trim()}
            onClick={async () => {
              setDetails([])
              const r = await create.run(
                () => api<{ created: number; skipped: string[]; errors: string[] }>('/api/admin/teams', { method: 'POST', body: { text: names } }),
                (res) => `Created ${res.created} team${res.created === 1 ? '' : 's'}.${res.skipped.length ? ` Skipped ${res.skipped.length} that already exist.` : ''}`,
              )
              if (r) {
                setDetails([...r.skipped.map((s) => `Already exists: ${s}`), ...r.errors])
                if (r.created > 0) setNames('')
              }
            }}
          >
            Create teams
          </button>
          <span className="font-mono text-sm text-dim">{data.teams.length} team(s) now</span>
        </div>
        <Message message={create.message} />
        {details.length > 0 && (
          <ul className="mt-2 list-inside list-disc text-sm text-amber">
            {details.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
      </section>

      <div className="space-y-5">
        <section className="panel p-5">
          <h2 className="panel-title mb-3">2 · Registered team records</h2>
          <div className="flex flex-wrap gap-3">
            <Link href="/admin/codes" target="_blank" className="btn btn-primary">
              Review registered teams
            </Link>
            <Link href="/admin" className="btn">
              Open teams tab
            </Link>
          </div>
          <p className="mt-3 text-sm text-dim">Use the Teams tab to inspect each registered member and manage active sessions.</p>
        </section>

        <section className="panel p-5">
          <h2 className="panel-title mb-3">Login lock-outs</h2>
          <p className="mb-3 text-sm text-dim">
            Failed registration attempts from one network are rate-limited. Clear the lock if a classroom network needs to try again.
          </p>
          <button className="btn" disabled={locks.busy} onClick={() => locks.run(() => api('/api/admin/clear-lockouts', { method: 'POST', body: {} }), 'Lock-outs cleared.')}>
            Clear login lock-outs
          </button>
          <Message message={locks.message} />
        </section>

        <section className="panel border-danger/50 p-5">
          <h2 className="panel-title mb-3 !text-danger">Reset event (for dry runs)</h2>
          <p className="mb-3 text-sm text-dim">
            Wipes <strong className="text-fg">all solves, hints, submissions, tab-switch logs and adjustments</strong> and sets the clock back to &quot;not started&quot;. Teams and their
            registered teams are kept.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input className="input !w-48" placeholder="type RESET" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Type RESET to confirm" />
            <button
              className="btn btn-danger"
              disabled={reset.busy || typed !== 'RESET'}
              onClick={async () => {
                const r = await reset.run(() => api('/api/admin/reset', { method: 'POST', body: { confirm: typed } }), 'Event reset. Everything is back to zero; teams kept.')
                if (r) setTyped('')
              }}
            >
              Reset event
            </button>
          </div>
          <Message message={reset.message} />
        </section>
      </div>
    </div>
  )
}
