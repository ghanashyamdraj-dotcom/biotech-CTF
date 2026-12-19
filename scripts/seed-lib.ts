import type { SupabaseClient } from '@supabase/supabase-js'
import { generateUniqueCodes } from '../lib/codes'

export interface SeedResult {
  eventStatus: string
  created: { name: string; code?: string | null }[]
  existingTeams: number
}

/**
 * - makes sure the single event_state row exists (the migration already inserts it; this is a safety net)
 * - optionally creates demo teams, but only when there are no teams yet (so it can never duplicate your real ones)
 */
export async function seedDatabase(client: SupabaseClient, options: { demoTeams?: number } = {}): Promise<SeedResult> {
  const upsert = await client.from('event_state').upsert({ id: 1 }, { onConflict: 'id', ignoreDuplicates: true })
  if (upsert.error) {
    throw new Error(
      `Could not reach the database tables (${upsert.error.message}). Did you run supabase/migrations/0001_init.sql in the Supabase SQL editor?`,
    )
  }
  const ev = await client.from('event_state').select('status').eq('id', 1)
  if (ev.error || !ev.data?.[0]) throw new Error(`event_state row is missing: ${ev.error?.message ?? 'no row'}`)

  const teams = await client.from('teams').select('id', { count: 'exact', head: true })
  if (teams.error) throw new Error(`Could not read teams: ${teams.error.message}`)
  const existingTeams = teams.count ?? 0

  const created: { name: string; code: string }[] = []
  const demo = options.demoTeams ?? 0
  if (demo > 0 && existingTeams === 0) {
    const codes = generateUniqueCodes(demo)
    const rows = codes.map((code, i) => ({
      name: `Demo Team ${String(i + 1).padStart(2, '0')}`,
      normalized_name: `demo team ${String(i + 1).padStart(2, '0')}`,
      code,
      members: [`Student ${i * 4 + 1}`, `Student ${i * 4 + 2}`, `Student ${i * 4 + 3}`, `Student ${i * 4 + 4}`],
    }))
    const inserted = await client.from('teams').insert(rows).select('name, code')
    if (inserted.error) throw new Error(`Could not create demo teams: ${inserted.error.message}`)
    created.push(...(inserted.data as { name: string; code: string }[]))
  }

  return { eventStatus: String(ev.data[0].status), created, existingTeams }
}
