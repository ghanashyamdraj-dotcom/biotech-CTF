'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ClientApiError } from './api'
import type { TimerPayload } from '@/lib/api-types'
import type { Phase } from '@/lib/timer'

/**
 * Fetches `path` now and then every `intervalMs`. `refresh()` fetches again immediately (e.g. after a submit).
 * `receivedAt` is performance.now() when the data arrived - countdowns tick from it, never from the laptop's wall clock.
 */
export function usePoll<T>(path: string, intervalMs = 5000) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ClientApiError | null>(null)
  const [receivedAt, setReceivedAt] = useState(0)
  const kick = useRef<() => void>(() => {})

  useEffect(() => {
    let alive = true
    let inflight = false
    let again = false
    let timeout: ReturnType<typeof setTimeout> | undefined

    const tick = async () => {
      if (inflight) {
        again = true
        return
      }
      inflight = true
      clearTimeout(timeout)
      try {
        const d = await api<T>(path)
        if (alive) {
          setData(d)
          setError(null)
          setReceivedAt(performance.now())
        }
      } catch (e) {
        if (alive) setError(e instanceof ClientApiError ? e : new ClientApiError(0, 'error', String(e)))
      } finally {
        inflight = false
        if (alive) {
          if (again) {
            again = false
            void tick()
          } else {
            timeout = setTimeout(() => void tick(), intervalMs)
          }
        }
      }
    }

    kick.current = () => void tick()
    void tick()
    return () => {
      alive = false
      clearTimeout(timeout)
    }
  }, [path, intervalMs])

  const refresh = useCallback(() => kick.current(), [])
  return { data, error, receivedAt, refresh }
}

/** Re-renders every `ms` while `active`, so countdowns move smoothly. */
export function useTicker(active: boolean, ms = 250): void {
  const [, setN] = useState(0)
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setN((n) => n + 1), ms)
    return () => clearInterval(id)
  }, [active, ms])
}

/** Milliseconds left on the event clock, counted down from the server's number. */
export function useRemainingMs(timer: TimerPayload | null | undefined, receivedAt: number): number {
  const running = timer?.phase === 'running'
  useTicker(running)
  if (!timer) return 0
  if (!running) return timer.remainingMs
  return Math.max(0, timer.remainingMs - (performance.now() - receivedAt))
}

/** The server's phase, except that a running clock that has hit zero is shown as "expired" at once. */
export function effectivePhase(timer: TimerPayload | null | undefined, remainingMs: number): Phase {
  if (!timer) return 'not_started'
  return timer.phase === 'running' && remainingMs <= 0 ? 'expired' : timer.phase
}
