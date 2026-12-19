'use client'
import { useEffect, useRef, type ReactNode } from 'react'

/** A simple confirmation dialog. Esc or a click on the backdrop cancels. */
export function Modal({ title, children, onClose, actions }: { title: string; children: ReactNode; onClose: () => void; actions: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4" onMouseDown={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="panel rise w-full max-w-xl border-amber/60 p-6"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 className="font-mono text-xl font-bold uppercase tracking-wider text-amber">{title}</h2>
        <div className="mt-4 text-lg leading-relaxed">{children}</div>
        <div className="mt-6 flex flex-wrap justify-end gap-3">{actions}</div>
      </div>
    </div>
  )
}
