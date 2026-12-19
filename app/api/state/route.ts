import { requireTeam } from '@/lib/server/auth'
import { handle, json } from '@/lib/server/http'
import { buildTeamState, loadSnapshot } from '@/lib/server/views'

/** Polled every few seconds by the team dashboard: timer, score, rank and (once running) the challenge cards. */
export const GET = handle(async (req) => {
  const team = await requireTeam(req)
  const snap = await loadSnapshot()
  return json(buildTeamState(team, snap))
})
