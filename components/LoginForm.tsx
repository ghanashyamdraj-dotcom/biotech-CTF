'use client'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { api } from './api'

interface LoginFormProps {
  variant?: 'default' | 'landing'
}

export function LoginForm({ variant = 'default' }: LoginFormProps) {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy || !code.trim()) return
    setBusy(true)
    setError(null)
    try {
      await api('/api/login', { method: 'POST', body: { code } })
      router.push('/play')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setBusy(false)
    }
  }

  const landing = variant === 'landing'

  return (
    <form onSubmit={onSubmit} className={landing ? 'space-y-5' : 'space-y-4'}>
      <label htmlFor="code" className={landing ? 'font-mono-tech block text-[11px] font-medium tracking-[0.18em] text-[#E5F4F0]' : 'panel-title block'}>
        {landing ? 'TEAM CODE' : 'Team code'}
      </label>
      <input
        id="code"
        className={landing ? 'bio-input font-mono-tech min-h-[52px] w-full rounded px-4 py-3 text-center text-xl font-semibold uppercase tracking-[0.2em] sm:text-2xl' : 'input text-center text-2xl font-bold uppercase tracking-[0.2em]'}
        placeholder="CODON-XXXX"
        value={code}
        onChange={(e) => {
          setCode(e.target.value.toUpperCase())
          if (error) setError(null)
        }}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'team-code-error' : undefined}
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        maxLength={64}
        autoFocus
      />
      <button
        className={landing ? 'bio-submit-btn font-mono-tech flex min-h-[50px] w-full items-center justify-center gap-2 px-6 py-3 text-xs font-semibold tracking-[0.2em]' : 'btn btn-primary w-full py-3 text-base'}
        disabled={busy || !code.trim()}
      >
        {busy ? 'AUTHENTICATING...' : landing ? 'ENTER LAB 7 →' : 'Enter Lab 7'}
      </button>
      <p role="alert" aria-live="polite" id="team-code-error" className={`min-h-[1.5rem] text-center font-mono text-sm ${error ? 'text-danger' : 'text-transparent'}`}>
        {error ?? '.'}
      </p>
    </form>
  )
}
