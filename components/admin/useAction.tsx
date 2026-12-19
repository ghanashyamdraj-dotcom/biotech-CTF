'use client'
import { useState } from 'react'

export interface ActionMessage {
  ok: boolean
  text: string
}

/** Runs an admin action, shows its result in plain words, then refreshes the page data. */
export function useAction(refresh: () => void) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<ActionMessage | null>(null)

  async function run<T>(action: () => Promise<T>, success: string | ((result: T) => string)): Promise<T | undefined> {
    setBusy(true)
    setMessage(null)
    try {
      const result = await action()
      setMessage({ ok: true, text: typeof success === 'function' ? success(result) : success })
      return result
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Something went wrong.' })
      return undefined
    } finally {
      setBusy(false)
      refresh()
    }
  }

  return { busy, message, run, clear: () => setMessage(null) }
}

export function Message({ message }: { message: ActionMessage | null }) {
  if (!message) return null
  return (
    <p role="status" className={`mt-3 font-mono text-sm ${message.ok ? 'text-accent' : 'text-danger'}`}>
      {message.text}
    </p>
  )
}
