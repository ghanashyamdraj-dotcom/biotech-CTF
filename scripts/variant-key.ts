/**
 * The organizer's key to the five versions of every challenge.
 *
 *   npm run variants                 who gets which version (20 team slots) + the answer of every version
 *   npm run variants -- 18           ... for 18 teams
 *   npm run variants -- --live       ... with the REAL team names, read from the database (needs .env.local)
 *   npm run variants -- --live --sheets      ... plus one answer sheet per team
 *
 * Team numbers follow the order the teams were created (the same order /admin lists them in when sorted by "created").
 * Keep this output private: it contains every answer.
 */
import { loadEnvConfig } from '@next/env'
import { createClient } from '@supabase/supabase-js'
import { challenges } from '../content/challenges'
import { formatAnswerKey, formatAssignment, formatSheets } from '../lib/variant-key'

async function main() {
  const args = process.argv.slice(2)
  const live = args.includes('--live')
  const sheets = args.includes('--sheets')
  const count = Number(args.find((a) => /^\d+$/.test(a)) ?? 20)

  let names = Array.from({ length: count }, (_, i) => `team ${i + 1}`)
  if (live) {
    loadEnvConfig(process.cwd())
    const url = process.env.SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) {
      console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Copy .env.example to .env.local and fill them in.')
      process.exit(1)
    }
    const client = createClient(url, key, { auth: { persistSession: false } })
    // the same order the app uses: created_at, then name
    const { data, error } = await client.from('teams').select('name').order('created_at', { ascending: true }).order('name', { ascending: true })
    if (error) throw new Error(error.message)
    names = (data ?? []).map((t: { name: string }) => t.name)
    if (names.length === 0) console.log('(no teams yet - showing the first 20 slots)\n')
    if (names.length === 0) names = Array.from({ length: 20 }, (_, i) => `team ${i + 1}`)
  }

  console.log(formatAssignment(challenges, names))
  console.log('\n' + formatAnswerKey(challenges))
  if (sheets) console.log(formatSheets(challenges, names))
}

main().catch((e) => {
  console.error(`\nCould not build the key: ${e instanceof Error ? e.message : e}`)
  process.exit(1)
})
