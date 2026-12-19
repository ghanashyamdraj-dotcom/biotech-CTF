import { requireTeamAuth } from '@/lib/server/auth'
import { ApiError, assertSameOrigin, handle, json, readJson } from '@/lib/server/http'
import { insertCompetitionIncident, listCompetitionIncidents, recoverCompetitionIncident } from '@/lib/server/store'

const CATEGORIES = ['fullscreen_exit', 'tab_hidden', 'window_blur', 'viewport_resize_suspected'] as const
type Category = (typeof CATEGORIES)[number]

export const POST = handle(async (req) => {
  assertSameOrigin(req)
  const { team, sessionId } = await requireTeamAuth(req)
  const body = await readJson<{ category?: unknown; route?: unknown; signals?: unknown }>(req, 4000)
  if (typeof body.category !== 'string' || !CATEGORIES.includes(body.category as Category)) throw new ApiError(400, 'bad_request', 'Unknown competition incident category.')
  const route = typeof body.route === 'string' ? body.route.slice(0, 240) : '/'
  const signals = Array.isArray(body.signals) ? body.signals.filter((signal): signal is string => typeof signal === 'string').slice(0, 12) : [body.category]
  const recent = await listCompetitionIncidents(team.id)
  const duplicate = recent.find((incident) => incident.session_id === sessionId && incident.category === body.category && Date.now() - Date.parse(incident.occurred_at) < 3000)
  if (duplicate) return json({ ok: true, incidentId: duplicate.id, deduplicated: true })
  const incident = await insertCompetitionIncident({ teamId: team.id, sessionId, category: body.category as Category, route, signals })
  return json({ ok: true, incidentId: incident.id })
})

export const GET = handle(async (req) => {
  const { team } = await requireTeamAuth(req)
  return json({ incidents: await listCompetitionIncidents(team.id) })
})

export const PATCH = handle(async (req) => {
  assertSameOrigin(req)
  const { team } = await requireTeamAuth(req)
  const body = await readJson<{ id?: unknown; route?: unknown }>(req, 1000)
  if (typeof body.id !== 'string') throw new ApiError(400, 'bad_request', 'Missing incident id.')
  await recoverCompetitionIncident(body.id, team.id, typeof body.route === 'string' ? body.route.slice(0, 240) : '/')
  return json({ ok: true })
})
