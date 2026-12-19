import { createClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startMockSupabase, type MockSupabase } from '../scripts/mock-supabase'
import { seedDatabase } from '../scripts/seed-lib'

let mock: MockSupabase
const client = () => createClient(mock.url, 'test-key', { auth: { persistSession: false } })

beforeAll(async () => {
  mock = await startMockSupabase()
})
afterAll(async () => {
  await mock.close()
})

describe('npm run seed', () => {
  it('makes sure the event row exists without creating teams by default', async () => {
    const r = await seedDatabase(client())
    expect(r).toMatchObject({ eventStatus: 'not_started', created: [], existingTeams: 0 })
  })

  it('creates demo teams once, with valid unique codes, and never duplicates them', async () => {
    const first = await seedDatabase(client(), { demoTeams: 5 })
    expect(first.created).toHaveLength(5)
    expect(new Set(first.created.map((t) => t.code)).size).toBe(5)
    for (const t of first.created) expect(t.code).toMatch(/^[A-Z]+-[A-Z2-9]{4}$/)

    const second = await seedDatabase(client(), { demoTeams: 5 })
    expect(second.created).toHaveLength(0)
    expect(second.existingTeams).toBe(5)
  })

  it('re-creates a missing event_state row (the single row the app needs)', async () => {
    await mock.pg.exec('delete from event_state where true')
    expect((await seedDatabase(client())).eventStatus).toBe('not_started')
  })

  it('explains what to do when the migration has not been run', async () => {
    await mock.pg.exec('drop table event_state cascade')
    await expect(seedDatabase(client())).rejects.toThrow(/migration/i)
  })
})
