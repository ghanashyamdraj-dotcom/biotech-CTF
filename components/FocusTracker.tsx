'use client'
import { useEffect } from 'react'

/**
 * Soft signal for invigilators: reports when the tab is hidden or the window loses focus.
 * The server only records it while the clock is running, and nothing is ever penalised automatically.
 * It is mounted on the /play pages only.
 */
export function FocusTracker() {
  useEffect(() => {
    const lastSent: Record<string, number> = {}
    const send = (type: 'blur' | 'hidden') => {
      const now = Date.now()
      if (now - (lastSent[type] ?? 0) < 1000) return // ignore flicker
      lastSent[type] = now
      fetch('/api/focus', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type }),
        keepalive: true,
      }).catch(() => {})
    }
    const onBlur = () => send('blur')
    const onVisibility = () => document.visibilityState === 'hidden' && send('hidden')
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])
  return null
}
