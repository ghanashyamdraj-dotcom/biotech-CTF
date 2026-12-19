/** Small display helpers shared by the UI and the CSV export. */

/** 125 -> "02:05", 3725 -> "1:02:05" */
export function mmss(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${two(m)}:${two(sec)}`
}

/** Milliseconds remaining -> "mm:ss", rounding UP so the clock never shows 00:00 while time is left. */
export function countdown(remainingMs: number): string {
  return mmss(Math.ceil(Math.max(0, remainingMs) / 1000))
}
