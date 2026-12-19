'use client'
import { useCallback, useState, type ReactNode } from 'react'
import { Modal } from '../Modal'

interface Ask {
  title: string
  body: ReactNode
  confirmLabel: string
  danger?: boolean
}

/**
 * A themed replacement for window.confirm():
 *   const { ask, dialog } = useConfirm()
 *   if (await ask({ title: 'End the event?', body: '...', confirmLabel: 'End now' })) { ... }
 *   return <>{...}{dialog}</>
 */
export function useConfirm() {
  const [pending, setPending] = useState<(Ask & { resolve: (ok: boolean) => void }) | null>(null)

  const ask = useCallback((options: Ask) => new Promise<boolean>((resolve) => setPending({ ...options, resolve })), [])

  const close = (ok: boolean) => {
    pending?.resolve(ok)
    setPending(null)
  }

  const dialog = pending ? (
    <Modal
      title={pending.title}
      onClose={() => close(false)}
      actions={
        <>
          <button className="btn" onClick={() => close(false)}>
            Cancel
          </button>
          <button className={`btn ${pending.danger ? 'btn-danger' : 'btn-primary'}`} data-autofocus onClick={() => close(true)}>
            {pending.confirmLabel}
          </button>
        </>
      }
    >
      {pending.body}
    </Modal>
  ) : null

  return { ask, dialog }
}
