import { requireAdmin } from '@/lib/server/auth'
import { handle } from '@/lib/server/http'
import { listTeams } from '@/lib/server/store'
import { toCsv } from '@/lib/csv'

/** Registered team members as an organizer-only CSV export. */
export const GET = handle(async (req) => {
  await requireAdmin(req)
  const teams = await listTeams()
  const { listTeamMembers } = await import('@/lib/server/store')
  const members = await listTeamMembers()
  return new Response('﻿' + toCsv([['team', 'member', 'usn', 'leader'], ...teams.flatMap((team) => members.filter((member) => member.team_id === team.id).map((member) => [team.name, member.full_name, member.usn, member.is_leader ? 'yes' : 'no']))]), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="lab7-registered-teams.csv"',
      'Cache-Control': 'no-store',
    },
  })
})
