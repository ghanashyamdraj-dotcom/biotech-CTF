'use client'
import { useRouter } from 'next/navigation'
import { useCallback, useState, type FormEvent } from 'react'
import { api } from './api'

interface LoginFormProps { variant?: 'default' | 'landing' }
interface Member { fullName: string; usn: string }

export function LoginForm({ variant = 'default' }: LoginFormProps) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [members, setMembers] = useState<Member[]>([{ fullName: '', usn: '' }, { fullName: '', usn: '' }])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const landing = variant === 'landing'
  const update = (index: number, field: keyof Member, value: string) => setMembers((current) => current.map((member, i) => (i === index ? { ...member, [field]: value } : member)))
  const [fullscreenError, setFullscreenError] = useState(false)
  const requestFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
      return Boolean(document.fullscreenElement)
    } catch {
      return false
    }
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError(null); setFullscreenError(false)
    const granted = await requestFullscreen()
    if (!granted) {
      setFullscreenError(true)
      setBusy(false)
      return
    }
    try {
      await api('/api/login', { method: 'POST', body: { name, members } })
      router.push('/play'); router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.')
      setBusy(false)
    }
  }

  return <form onSubmit={onSubmit} className={landing ? 'space-y-5' : 'space-y-4'}>
    <label htmlFor="team-name" className={landing ? 'font-rostex block text-[11px] font-bold tracking-[0.18em] text-[#E5F4F0]' : 'panel-title block'}>TEAM NAME</label>
    <input id="team-name" className={landing ? 'bio-input font-rostex min-h-[52px] w-full box-border rounded px-4 py-3 text-center text-[clamp(0.85rem,2.1vw,1.1rem)] tracking-[0.1em] font-medium' : 'input'} placeholder="Enter your team name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus required />
    <div className="space-y-3">
      <div className="flex items-center justify-between"><label className={landing ? 'font-rostex text-[11px] font-bold tracking-[0.18em]' : 'panel-title'}>TEAM MEMBERS</label><span className="text-xs text-[#91AAA3]">{members.length}/4 · first member is leader</span></div>
      {members.map((member, index) => <div key={index} className="grid gap-2 sm:grid-cols-2">
        <input className={landing ? 'bio-input font-rostex min-h-[46px] rounded px-3 py-2 text-sm' : 'input'} placeholder={index === 0 ? 'Team leader full name' : 'Full name'} value={member.fullName} onChange={(e) => update(index, 'fullName', e.target.value)} maxLength={120} required />
        <div className="flex gap-2"><input className={landing ? 'bio-input font-rostex min-h-[46px] min-w-0 flex-1 rounded px-3 py-2 text-sm uppercase' : 'input min-w-0 flex-1'} placeholder="USN" value={member.usn} onChange={(e) => update(index, 'usn', e.target.value)} maxLength={64} required />{index > 1 && <button type="button" className="btn btn-sm" onClick={() => setMembers((current) => current.filter((_, i) => i !== index))} aria-label={`Remove member ${index + 1}`}>×</button>}</div>
      </div>)}
      {members.length < 4 && <button type="button" className="btn w-full font-rostex text-xs tracking-[0.15em]" onClick={() => setMembers((current) => [...current, { fullName: '', usn: '' }])}>+ Add member</button>}
    </div>
    <button className={landing ? 'bio-submit-btn font-rostex flex min-h-[50px] w-full items-center justify-center gap-2 px-6 py-3 text-xs font-bold tracking-[0.22em]' : 'btn btn-primary w-full py-3 text-base'} disabled={busy}>{busy ? 'REGISTERING...' : 'START →'}</button>
    {fullscreenError && <div className="border border-[#FF7A8A]/50 bg-[#FF7A8A]/10 p-3 text-center text-sm text-[#FFB0BA]" role="alert"><strong className="block font-mono tracking-[0.16em]">FULLSCREEN REQUIRED</strong><span>You must approve fullscreen access to participate in this competition.</span><button type="button" className="mt-2 underline" onClick={() => void requestFullscreen().then((granted) => setFullscreenError(!granted))}>RETRY FULLSCREEN</button></div>}
    <p role="alert" aria-live="polite" className={`min-h-[1.5rem] text-center font-mono text-sm ${error ? 'text-danger' : 'text-transparent'}`}>{error ?? '.'}</p>
  </form>
}
