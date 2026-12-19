import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { FocusTracker } from '@/components/FocusTracker'
import { FullscreenLockdown } from '@/components/FullscreenLockdown'
import { currentTeamId } from '@/lib/server/session-next'

/** Everything under /play needs a team login (the API checks it again on every request). */
export default async function PlayLayout({ children }: { children: ReactNode }) {
  let teamId: string | null = null
  try {
    teamId = await currentTeamId()
  } catch {
    teamId = null
  }
  if (!teamId) redirect('/')
  return (
    <FullscreenLockdown required>
      <FocusTracker />
      {children}
    </FullscreenLockdown>
  )
}
