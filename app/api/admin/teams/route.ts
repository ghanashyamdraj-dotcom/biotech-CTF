import { requireAdmin } from '@/lib/server/auth'
import { ApiError, assertSameOrigin, handle, json, readJson } from '@/lib/server/http'
import { createTeamsFromText } from '@/lib/server/teams'
import { deleteTeam, getEvent, listTeamMembers, listTeams, revokeTeamSession } from '@/lib/server/store'

/** Registered teams and members (admin only). */
export const GET = handle(async (req) => {
  await requireAdmin(req)
  const [teams, members] = await Promise.all([listTeams(), listTeamMembers()])
  return json({ teams: teams.map((t) => ({ id: t.id, name: t.name, members: members.filter((m) => m.team_id === t.id).map((m) => ({ fullName: m.full_name, usn: m.usn, isLeader: m.is_leader })), createdAt: t.created_at, sessionActive: Boolean(t.active_session_id) })) })
})

/** Bulk-create organizer records for migration support. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  await requireAdmin(req)
  const body = await readJson<{ text?: unknown }>(req, 50_000)
  if (typeof body.text !== 'string' || !body.text.trim()) throw new ApiError(400, 'bad_request', 'Paste at least one team name.')
  const { created, skipped, errors } = await createTeamsFromText(body.text)
  return json({ created: created.length, skipped, errors })
})

/** Delete a team before the event, or revoke only its active browser session. */
export const DELETE = handle(async (req) => {
  assertSameOrigin(req)
  await requireAdmin(req)
  const body = await readJson<{ id?: unknown; action?: unknown }>(req, 300)
  if (typeof body.id !== 'string') throw new ApiError(400, 'bad_request', 'Missing team id.')
  if (body.action === 'force_logout') {
    await revokeTeamSession(body.id, 'force_logout')
    return json({ ok: true })
  }
  if ((await getEvent()).status !== 'not_started') throw new ApiError(409, 'bad_state', 'Teams can only be deleted before the event starts. Use "Reset event" first.')
  await deleteTeam(body.id)
  return json({ ok: true })
})
