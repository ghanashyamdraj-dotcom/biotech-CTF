import { requireAdmin } from '@/lib/server/auth'
import { handle, json } from '@/lib/server/http'
import { buildAdminOverview } from '@/lib/server/views'

/** Everything the organizer page shows, in one poll: live (never frozen) standings, feeds, hint usage, focus counts. */
export const GET = handle(async (req) => {
  await requireAdmin(req)
  return json(await buildAdminOverview())
})
