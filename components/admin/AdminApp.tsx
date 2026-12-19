'use client'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import type { AdminOverview } from '@/lib/api-types'
import { api } from '../api'
import { Countdown, PhaseChip } from '../Countdown'
import { effectivePhase, usePoll, useRemainingMs } from '../hooks'
import { ControlTab } from './ControlTab'
import { FeedsTab } from './FeedsTab'
import { SetupTab } from './SetupTab'
import { TeamsTab } from './TeamsTab'

type Tab = 'control' | 'teams' | 'feeds' | 'setup'
const TABS: { id: Tab; label: string }[] = [
  { id: 'control', label: 'Control' },
  { id: 'teams', label: 'Teams' },
  { id: 'feeds', label: 'Feeds' },
  { id: 'setup', label: 'Setup' },
]

function AdminLogin({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api('/api/admin/login', { method: 'POST', body: { password } })
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <div className="panel p-7">
        <h1 className="glow mb-1 font-mono text-2xl font-black uppercase text-accent">Organizer console</h1>
        <p className="mb-5 text-sm text-dim">Breach at Lab 7 · admin only</p>
        <form onSubmit={submit} className="space-y-4">
          <label className="panel-title block" htmlFor="pw">
            Password
          </label>
          <input id="pw" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="current-password" />
          <button className="btn btn-primary w-full" disabled={busy || !password}>
            {busy ? 'Checking...' : 'Enter'}
          </button>
          <p role="alert" className="min-h-[1.5rem] font-mono text-sm text-danger">
            {error}
          </p>
        </form>
        <Link href="/" className="text-sm text-dim underline">
          Back to the team login
        </Link>
      </div>
    </main>
  )
}

export function AdminApp() {
  const { data, error, receivedAt, refresh } = usePoll<AdminOverview>('/api/admin/overview', 4000)
  const [tab, setTab] = useState<Tab>('control')
  const remaining = useRemainingMs(data?.timer, receivedAt)
  const phase = effectivePhase(data?.timer, remaining)

  if (error?.status === 401) return <AdminLogin onDone={refresh} />

  async function logout() {
    await api('/api/admin/logout', { method: 'POST', body: {} }).catch(() => {})
    window.location.reload()
  }

  return (
    <>
      <header className="border-b border-line bg-bg/70 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-5 gap-y-2 px-6 py-3">
          <h1 className="glow font-mono text-lg font-bold uppercase tracking-[0.2em] text-accent">Organizer console</h1>
          {data && <PhaseChip phase={phase} />}
          {data && <Countdown timer={data.timer} receivedAt={receivedAt} className="text-3xl" />}
          <nav className="ml-auto flex gap-2" aria-label="Sections">
            {TABS.map((t) => (
              <button key={t.id} className={`btn btn-sm ${tab === t.id ? 'btn-primary' : ''}`} onClick={() => setTab(t.id)} aria-pressed={tab === t.id}>
                {t.label}
              </button>
            ))}
            <button className="btn btn-sm" onClick={logout}>
              Log out
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-6 py-5">
        {error && (
          <p role="status" className="mb-4 rounded border border-amber/60 bg-amber/10 px-4 py-2 font-mono text-sm text-amber">
            Connection problem - retrying. {error.message}
          </p>
        )}
        {!data ? (
          <p className="cursor py-24 text-center font-mono text-2xl text-dim">Connecting</p>
        ) : tab === 'control' ? (
          <ControlTab data={data} receivedAt={receivedAt} refresh={refresh} />
        ) : tab === 'teams' ? (
          <TeamsTab data={data} refresh={refresh} />
        ) : tab === 'feeds' ? (
          <FeedsTab data={data} />
        ) : (
          <SetupTab data={data} refresh={refresh} />
        )}
      </main>
    </>
  )
}
