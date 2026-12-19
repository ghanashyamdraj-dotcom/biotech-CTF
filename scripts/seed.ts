/**
 * Prepares the database for the event.
 *
 *   npm run seed                  make sure the event_state row exists
 *   npm run seed -- --demo        ...and create 6 demo teams (only if there are no teams yet)
 *   npm run seed -- --demo=18     ...or any number of demo teams
 *
 * Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local (the same file `npm run dev` uses).
 * Run the SQL migration in the Supabase SQL editor FIRST.
 */
import { loadEnvConfig } from '@next/env'
import { createClient } from '@supabase/supabase-js'
import { seedDatabase } from './seed-lib'

async function main() {
  loadEnvConfig(process.cwd())
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Copy .env.example to .env.local and fill them in.')
    process.exit(1)
  }

  const demoArg = process.argv.find((a) => a === '--demo' || a.startsWith('--demo='))
  const demoTeams = demoArg ? Number(demoArg.split('=')[1] ?? 6) || 6 : 0

  const client = createClient(url, key, { auth: { persistSession: false } })
  const result = await seedDatabase(client, { demoTeams })

  console.log(`Database OK - event status: ${result.eventStatus}, teams already present: ${result.existingTeams}`)
  if (result.created.length) {
    console.log(`\nCreated ${result.created.length} demo teams:\n`)
    for (const t of result.created) console.log(`  ${t.name.padEnd(14)} ${t.code}`)
    console.log('\nUse "Reset event" and delete these teams in /admin before the real event.')
  } else if (demoTeams > 0) {
    console.log('Demo teams not created: there are already teams in the database.')
  }
}

main().catch((e) => {
  console.error(`\nSeed failed: ${e instanceof Error ? e.message : e}`)
  process.exit(1)
})
