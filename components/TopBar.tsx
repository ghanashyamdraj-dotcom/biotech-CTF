'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { api } from './api'

/** Header shared by the team pages. */
export function TopBar({ teamName, children }: { teamName?: string; children?: ReactNode }) {
  const router = useRouter()

  async function logout() {
    await api('/api/logout', { method: 'POST', body: {} }).catch(() => {})
    router.replace('/')
    router.refresh()
  }

  return (
    <header className="border-b border-line bg-bg/70 backdrop-blur">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3">
        <Link href="/play" className="glow font-mono text-lg font-bold tracking-[0.22em] text-accent">
          BREACH//LAB7
        </Link>
        {teamName && <span className="chip chip-green !text-sm">{teamName}</span>}
        {children}
        <nav className="ml-auto flex items-center gap-2">
          <Link href="/rules" className="btn btn-sm">
            Rules
          </Link>
          <Link href="/leaderboard" className="btn btn-sm">
            Leaderboard
          </Link>
          <button className="btn btn-sm" onClick={logout}>
            Log out
          </button>
        </nav>
      </div>
    </header>
  )
}
