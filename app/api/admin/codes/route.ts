import { requireAdmin } from '@/lib/server/auth'
import { handle } from '@/lib/server/http'
import { listTeams } from '@/lib/server/store'
import { codesCsv } from '@/lib/export'

/** Team codes as a CSV to download and hand out. */
export const GET = handle(async (req) => {
  await requireAdmin(req)
  return new Response('﻿' + codesCsv(await listTeams()), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="lab7-team-codes.csv"',
      'Cache-Control': 'no-store',
    },
  })
})
