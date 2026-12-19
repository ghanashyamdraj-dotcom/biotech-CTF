import { handle, json } from '@/lib/server/http'
import { buildLeaderboard, loadSnapshot } from '@/lib/server/views'

/** Public (the projector has no login). Frozen automatically in the last minutes; unfrozen when the organizer ends the event. */
export const GET = handle(async () => {
  return json(buildLeaderboard(await loadSnapshot()))
})
