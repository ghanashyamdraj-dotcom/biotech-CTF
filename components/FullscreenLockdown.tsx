'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'

const CATEGORIES = ['fullscreen_exit', 'tab_hidden', 'window_blur', 'viewport_resize_suspected'] as const
type Category = (typeof CATEGORIES)[number]

type LockdownState =
  | 'fullscreen_not_requested'
  | 'fullscreen_requesting'
  | 'fullscreen_active'
  | 'fullscreen_exit_detected'
  | 'violation_pending'
  | 'awaiting_resume'
  | 'fullscreen_restored'

interface ViolationInfo {
  category: Category
  title: string
  message: string
  id: string | null
  at: string
}

function suspiciousViewport() {
  const width = window.visualViewport?.width ?? window.innerWidth
  const height = window.visualViewport?.height ?? window.innerHeight
  return width < window.screen.availWidth * 0.72 || height < window.screen.availHeight * 0.72
}

export function FullscreenLockdown({ children, required = false }: { children: ReactNode; required?: boolean }) {
  const pathname = usePathname()
  const [state, setState] = useState<LockdownState>(() => (typeof document !== 'undefined' && document.fullscreenElement ? 'fullscreen_active' : 'fullscreen_not_requested'))
  const [violation, setViolation] = useState<ViolationInfo | null>(null)
  const [lastEvent, setLastEvent] = useState<string>('mounted')

  const stabilizing = useRef(true)
  const lastSignal = useRef<Record<string, number>>({})
  const pendingRecovery = useRef<string | null>(null)
  const [diagVisible, setDiagVisible] = useState(true)

  // Stabilization timer on mount / navigation
  useEffect(() => {
    stabilizing.current = true
    if (document.fullscreenElement) {
      setState('fullscreen_active')
    }
    const timer = setTimeout(() => {
      stabilizing.current = false
    }, 1200)
    return () => clearTimeout(timer)
  }, [pathname])

  const enter = useCallback(async () => {
    setState('fullscreen_requesting')
    setLastEvent('enter_requested')
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
      }
      const granted = Boolean(document.fullscreenElement)
      if (!granted) throw new Error('Fullscreen was not granted by browser.')
      setState('fullscreen_active')
      setLastEvent('fullscreen_granted')
      stabilizing.current = true
      setTimeout(() => {
        stabilizing.current = false
      }, 1000)

      if (pendingRecovery.current) {
        const id = pendingRecovery.current
        pendingRecovery.current = null
        await fetch('/api/incidents', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id, route: pathname }),
        }).catch(() => {})
      }
      setViolation(null)
      return true
    } catch {
      setState('awaiting_resume')
      setLastEvent('fullscreen_request_failed')
      return false
    }
  }, [pathname])

  const record = useCallback(async (category: Category, signals: string[] = [category]) => {
    if (stabilizing.current) return
    const now = Date.now()
    if (now - (lastSignal.current[category] ?? 0) < 4000) return
    lastSignal.current[category] = now
    setLastEvent(`violation_${category}`)

    const occurred = new Date().toISOString()
    let title = 'SECURITY VIOLATION DETECTED'
    let message = 'An event affecting competition integrity was recorded.'

    if (category === 'fullscreen_exit') {
      title = 'FULLSCREEN EXITED'
      message = "You have exited the competition's fullscreen mode. This incident has been recorded and the organiser has been notified."
      setState('awaiting_resume')
    } else if (category === 'tab_hidden') {
      title = 'COMPETITION TAB LEFT'
      message = 'The competition tab became hidden. This incident has been recorded and the organiser has been notified.'
    } else if (category === 'window_blur') {
      title = 'COMPETITION WINDOW LOST FOCUS'
      message = 'The competition window temporarily lost focus. This incident has been recorded and the organiser has been notified.'
    } else if (category === 'viewport_resize_suspected') {
      title = 'SUSPICIOUS VIEWPORT RESIZE'
      message = 'A suspicious viewport resize or split-screen activity was detected. This incident has been recorded and the organiser has been notified.'
    }

    try {
      const response = await fetch('/api/incidents', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ category, route: pathname, signals }),
        keepalive: true,
      })
      const body = (await response.json()) as { incidentId?: string }
      setViolation({ category, title, message, id: body.incidentId ?? null, at: occurred })
      if (category === 'fullscreen_exit') {
        pendingRecovery.current = body.incidentId ?? null
      }
    } catch {
      setViolation({ category, title, message, id: null, at: occurred })
    }
  }, [pathname])

  useEffect(() => {
    const onFullscreenChange = () => {
      const isFs = Boolean(document.fullscreenElement)
      setLastEvent(`fullscreenchange_${isFs ? 'active' : 'exit'}`)
      if (isFs) {
        setState('fullscreen_active')
        setViolation(null)
      } else {
        if (!stabilizing.current && state === 'fullscreen_active') {
          setState('awaiting_resume')
          void record('fullscreen_exit')
        }
      }
    }

    const onFullscreenError = () => {
      setLastEvent('fullscreenerror')
      if (!stabilizing.current) {
        void record('fullscreen_exit', ['fullscreenerror'])
      }
    }

    const onVisibilityChange = () => {
      setLastEvent(`visibility_${document.visibilityState}`)
      if (document.visibilityState === 'hidden' && !stabilizing.current) {
        void record('tab_hidden')
      }
    }

    const onWindowBlur = () => {
      setLastEvent('window_blur')
      if (!stabilizing.current && document.hasFocus() === false) {
        void record('window_blur')
      }
    }

    const onResize = () => {
      setLastEvent('window_resize')
      if (!stabilizing.current && suspiciousViewport()) {
        void record('viewport_resize_suspected')
      }
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)
    document.addEventListener('fullscreenerror', onFullscreenError)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('blur', onWindowBlur)
    window.addEventListener('resize', onResize)
    window.visualViewport?.addEventListener('resize', onResize)

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      document.removeEventListener('fullscreenerror', onFullscreenError)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('blur', onWindowBlur)
      window.removeEventListener('resize', onResize)
      window.visualViewport?.removeEventListener('resize', onResize)
    }
  }, [record, state])

  const isFullscreenActive = Boolean(typeof document !== 'undefined' && document.fullscreenElement)
  const isBlocked = required && (!isFullscreenActive || state === 'awaiting_resume' || state === 'fullscreen_not_requested')

  return (
    <div className="relative min-h-screen">
      {children}

      {/* Development Diagnostics HUD */}
      {process.env.NODE_ENV === 'development' && diagVisible && (
        <div className="fixed bottom-3 right-3 z-[999] max-w-xs border border-[#36E6B5]/40 bg-[#020708]/90 p-3 font-mono text-[10px] text-[#E5F4F0] shadow-lg backdrop-blur">
          <div className="mb-2 flex items-center justify-between border-b border-[#36E6B5]/20 pb-1">
            <span className="font-semibold text-[#36E6B5]">LOCKDOWN DIAGNOSTICS</span>
            <button className="text-[#91AAA3] hover:text-[#E5F4F0]" onClick={() => setDiagVisible(false)}>[X]</button>
          </div>
          <div className="space-y-1">
            <div>FS Element: <span className={isFullscreenActive ? 'text-[#36E6B5]' : 'text-[#FF7A8A]'}>{String(isFullscreenActive)}</span></div>
            <div>State: <span className="text-[#36E6B5]">{state}</span></div>
            <div>Visibility: <span className="text-[#E5F4F0]">{typeof document !== 'undefined' ? document.visibilityState : 'N/A'}</span></div>
            <div>Has Focus: <span className="text-[#E5F4F0]">{typeof document !== 'undefined' ? String(document.hasFocus()) : 'N/A'}</span></div>
            <div>Viewport: <span className="text-[#E5F4F0]">{typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'N/A'}</span></div>
            <div>Screen: <span className="text-[#E5F4F0]">{typeof screen !== 'undefined' ? `${screen.width}x${screen.height}` : 'N/A'}</span></div>
            <div>Last Event: <span className="text-[#36E6B5]">{lastEvent}</span></div>
            <div>Stabilizing: <span className={stabilizing.current ? 'text-[#FFD166]' : 'text-[#36E6B5]'}>{String(stabilizing.current)}</span></div>
            <div>Required: <span className="text-[#E5F4F0]">{String(required)}</span></div>
          </div>
        </div>
      )}

      {/* Lockdown Modal / Warning Overlay */}
      {isBlocked && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#020708]/95 p-6 text-[#E5F4F0]" role="alertdialog" aria-modal="true">
          <div className="registration-panel w-full max-w-lg space-y-5 p-8 text-center">
            <p className="font-mono-tech text-xs tracking-[0.2em] text-[#FF7A8A]">
              {violation?.title ?? 'EMERGENCY — COMPETITION WINDOW LEFT'}
            </p>
            <h2 className="font-serif-editorial text-3xl tracking-[0.08em]">
              {violation?.category === 'fullscreen_exit' ? 'FULLSCREEN EXITED' : 'FULLSCREEN REQUIRED'}
            </h2>
            <p className="text-sm leading-relaxed text-[#91AAA3]">
              {violation?.message ?? 'Your team must be in website fullscreen mode to participate in the competition.'}
            </p>
            {violation && (
              <p className="font-mono text-xs text-[#91AAA3]">
                {violation.category} · {new Date(violation.at).toLocaleTimeString()}
              </p>
            )}
            <button
              className="bio-submit-btn w-full px-5 py-3 font-mono-tech text-xs tracking-[0.18em]"
              onClick={() => void enter()}
            >
              RESUME FULLSCREEN →
            </button>
          </div>
        </div>
      )}

      {/* Non-blocking violation notification banner for tab hidden / blur when fullscreen is still active */}
      {!isBlocked && violation && violation.category !== 'fullscreen_exit' && (
        <div className="fixed top-4 right-4 z-[90] max-w-md border border-[#FF7A8A]/50 bg-[#020708]/95 p-4 text-[#E5F4F0] shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] tracking-widest text-[#FF7A8A]">{violation.title}</p>
              <p className="mt-1 text-xs text-[#91AAA3]">{violation.message}</p>
            </div>
            <button
              className="font-mono text-xs text-[#36E6B5] hover:underline"
              onClick={() => setViolation(null)}
            >
              [DISMISS]
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
