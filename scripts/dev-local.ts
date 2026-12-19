/**
 * Runs the WHOLE app on your own laptop with no Supabase account:
 *   - an embedded Postgres (PGlite) with the real migration, speaking the Supabase REST API
 *   - 6 demo teams (first run only)
 *   - `next dev`
 *
 *   npm run dev:local                 start (data is kept in .data/pglite between runs)
 *   npm run dev:local -- --fresh      wipe the local data first
 *
 * Organizer password for local runs: "admin" (override with ADMIN_PASSWORD).
 */
import { createClient } from '@supabase/supabase-js'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { startMockSupabase } from './mock-supabase'
import { seedDatabase } from './seed-lib'

async function main() {
  const root = process.cwd()
  const dataDir = path.join(root, '.data')
  if (process.argv.includes('--fresh')) fs.rmSync(dataDir, { recursive: true, force: true })

  const mock = await startMockSupabase({ dataDir: path.join(dataDir, 'pglite') })
  const key = 'local-mock-service-role-key'
  const adminPassword = process.env.ADMIN_PASSWORD ?? 'admin'

  const client = createClient(mock.url, key, { auth: { persistSession: false } })
  const seeded = await seedDatabase(client, { demoTeams: Number(process.env.DEMO_TEAMS ?? 6) })
  const teams = (await client.from('teams').select('name, code').order('created_at')).data as { name: string; code: string }[]

  const port = process.env.PORT ?? '3000'
  console.log('\n  BREACH AT LAB 7 - local mode (no Supabase needed)')
  console.log('  -------------------------------------------------')
  console.log(`  App        http://localhost:${port}`)
  console.log(`  Organizer  http://localhost:${port}/admin   password: ${adminPassword}`)
  console.log(`  Database   embedded Postgres in .data/pglite${seeded.created.length ? ' (new)' : ''}`)
  console.log('\n  Team codes:')
  for (const t of teams) console.log(`    ${t.name.padEnd(14)} ${t.code}`)
  console.log('')

  const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next')
  const child = spawn(process.execPath, [nextBin, 'dev', '-p', port], {
    stdio: 'inherit',
    env: {
      ...process.env,
      SUPABASE_URL: mock.url,
      SUPABASE_SERVICE_ROLE_KEY: key,
      SESSION_SECRET: process.env.SESSION_SECRET ?? 'local-dev-session-secret-local-dev-session-secret',
      ADMIN_PASSWORD: adminPassword,
    },
  })

  let closing = false
  const shutdown = async (code: number) => {
    if (closing) return
    closing = true
    child.kill()
    await mock.close().catch(() => {})
    process.exit(code)
  }
  child.on('exit', (code) => void shutdown(code ?? 0))
  process.on('SIGINT', () => void shutdown(0))
  process.on('SIGTERM', () => void shutdown(0))
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
