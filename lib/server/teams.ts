import 'server-only'
import { generateUniqueCodes, parseTeamList } from '@/lib/codes'
import type { TeamRow } from '@/lib/types'
import { DbError } from './db'
import { ApiError } from './http'
import { insertTeams, listTeams } from './store'

const MAX_TEAMS = 100

/** Bulk-create teams from pasted names. Existing team names are skipped; codes are generated here. */
export async function createTeamsFromText(text: string): Promise<{ created: TeamRow[]; skipped: string[]; errors: string[] }> {
  const { teams: parsed, errors } = parseTeamList(text)
  const existing = await listTeams()
  const known = new Set(existing.map((t) => t.name.toLowerCase()))
  const toCreate = parsed.filter((t) => !known.has(t.name.toLowerCase()))
  const skipped = parsed.filter((t) => known.has(t.name.toLowerCase())).map((t) => t.name)

  if (existing.length + toCreate.length > MAX_TEAMS) throw new ApiError(400, 'bad_request', `That would be more than ${MAX_TEAMS} teams.`)
  if (toCreate.length === 0) return { created: [], skipped, errors }

  for (let attempt = 0; ; attempt++) {
    const codes = generateUniqueCodes(toCreate.length, existing.map((t) => t.code))
    try {
      const created = await insertTeams(toCreate.map((t, i) => ({ name: t.name, members: t.members, code: codes[i] })))
      return { created, skipped, errors }
    } catch (e) {
      // 23505 = unique violation: another admin click created the same code at the same moment. Roll new ones.
      if (e instanceof DbError && e.code === '23505' && attempt < 3) continue
      throw e
    }
  }
}
