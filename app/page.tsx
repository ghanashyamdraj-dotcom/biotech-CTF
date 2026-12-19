import { currentTeamId } from '@/lib/server/session-next'
import { LandingPage } from '@/components/LandingPage'

export default async function Landing() {
  let signedIn = false
  try {
    signedIn = (await currentTeamId()) !== null
  } catch {
    // SESSION_SECRET not configured yet: show the login form and let the API explain the problem.
  }

  return <LandingPage signedIn={signedIn} />
}
