import 'server-only'
import { parseTeamList } from '@/lib/codes'
import type { TeamRow } from '@/lib/types'
import { DbError } from './db'
import { ApiError } from './http'
import { insertTeams, listTeams } from './store'

const MAX_TEAMS = 100

/** Bulk-create organizer records from pasted names. Self-registration is the normal team flow. */
export async function createTeamsFromText(text: string): Promise<{ created: TeamRow[]; skipped: string[]; errors: string[] }> {
  const { teams: parsed, errors } = parseTeamList(text)
  const existing = await listTeams()
  const known = new Set(existing.map((t) => t.name.toLowerCase()))
  const toCreate = parsed.filter((t) => !known.has(t.name.toLowerCase()))
  const skipped = parsed.filter((t) => known.has(t.name.toLowerCase())).map((t) => t.name)

  if (existing.length + toCreate.length > MAX_TEAMS) throw new ApiError(400, 'bad_request', `That would be more than ${MAX_TEAMS} teams.`)
  if (toCreate.length === 0) return { created: [], skipped, errors }

  try {
    const created = await insertTeams(toCreate.map((t) => ({ name: t.name, members: t.members, code: null })))
    return { created, skipped, errors }
  } catch (e) {
    if (e instanceof DbError && e.code === '23505') throw new ApiError(409, 'already_registered', 'A team with one of those names was registered at the same time.')
    throw e
  }
}
