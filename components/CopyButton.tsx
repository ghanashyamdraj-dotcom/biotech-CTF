'use client'
import { useState } from 'react'

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // clipboard API needs https/localhost; fall back to the old way so it still works on any page
      const area = document.createElement('textarea')
      area.value = text
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      area.remove()
    }
    setDone(true)
    setTimeout(() => setDone(false), 1600)
  }

  return (
    <button type="button" className={`btn btn-sm ${done ? 'btn-primary' : ''}`} onClick={copy}>
      {done ? 'Copied' : label}
    </button>
  )
}
