'use client'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { api } from './api'

export function LoginForm() {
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

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label htmlFor="code" className="panel-title block">
        Team code
      </label>
      <input
        id="code"
        className="input text-center text-2xl font-bold uppercase tracking-[0.2em]"
        placeholder="CODON-XXXX"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        maxLength={40}
        autoFocus
      />
      <button className="btn btn-primary w-full py-3 text-base" disabled={busy || !code.trim()}>
        {busy ? 'Authenticating...' : 'Enter Lab 7'}
      </button>
      <p role="alert" aria-live="polite" className={`min-h-[1.5rem] text-center font-mono text-sm ${error ? 'text-danger' : 'text-transparent'}`}>
        {error ?? '.'}
      </p>
    </form>
  )
}
