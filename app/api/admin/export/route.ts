import { requireAdmin } from '@/lib/server/auth'
import { handle } from '@/lib/server/http'
import { standingsFor, loadSnapshot } from '@/lib/server/views'
import { resultsCsv } from '@/lib/export'

/** Final results CSV (live, never frozen): rank, team, members, score, solves, hints used, last solve time, marks /20. */
export const GET = handle(async (req) => {
  await requireAdmin(req)
  const csv = resultsCsv(standingsFor(await loadSnapshot(), 'live'))
  return new Response('﻿' + csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="lab7-final-results.csv"',
      'Cache-Control': 'no-store',
    },
  })
})
