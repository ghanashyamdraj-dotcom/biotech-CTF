'use client'
import { useRouter } from 'next/navigation'
import { api } from './api'

export function LogoutButton({ label = 'Switch team' }: { label?: string }) {
  const router = useRouter()
  return (
    <button
      className="btn w-full"
      onClick={async () => {
        await api('/api/logout', { method: 'POST', body: {} }).catch(() => {})
        router.refresh()
      }}
    >
      {label}
    </button>
  )
}
