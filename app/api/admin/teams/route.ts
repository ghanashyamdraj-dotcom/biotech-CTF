import { requireAdmin } from '@/lib/server/auth'
import { ApiError, assertSameOrigin, handle, json, readJson } from '@/lib/server/http'
import { createTeamsFromText } from '@/lib/server/teams'
import { deleteTeam, getEvent, listTeams } from '@/lib/server/store'

/** Teams with their login codes (admin only) - used by the printable sheet. */
export const GET = handle(async (req) => {
  await requireAdmin(req)
  const teams = await listTeams()
  return json({ teams: teams.map((t) => ({ id: t.id, name: t.name, code: t.code, members: t.members })) })
})

/** Bulk-create teams from pasted names; codes are generated server-side. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  await requireAdmin(req)
  const body = await readJson<{ text?: unknown }>(req, 50_000)
  if (typeof body.text !== 'string' || !body.text.trim()) throw new ApiError(400, 'bad_request', 'Paste at least one team name.')
  const { created, skipped, errors } = await createTeamsFromText(body.text)
  return json({ created: created.length, skipped, errors })
})

/** Delete a team - only before the event starts (afterwards it would erase scores). */
export const DELETE = handle(async (req) => {
  assertSameOrigin(req)
  await requireAdmin(req)
  const body = await readJson<{ id?: unknown }>(req, 200)
  if (typeof body.id !== 'string') throw new ApiError(400, 'bad_request', 'Missing team id.')
  if ((await getEvent()).status !== 'not_started') {
    throw new ApiError(409, 'bad_state', 'Teams can only be deleted before the event starts. Use "Reset event" first.')
  }
  await deleteTeam(body.id)
  return json({ ok: true })
})
