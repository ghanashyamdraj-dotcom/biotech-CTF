import { createHash, randomBytes } from 'node:crypto'
import { validateRegistrationInput } from '@/lib/team-registration'
import { assertSameOrigin, handle, json, readJson, ApiError } from '@/lib/server/http'
import { TEAM_COOKIE, sessionCookie } from '@/lib/server/session'
import { registerTeam } from '@/lib/server/store'

/** Public team registration. There are no team codes or team passwords. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  const body = await readJson<{ name?: unknown; members?: unknown }>(req, 12_000)
  let input: ReturnType<typeof validateRegistrationInput>
  try {
    input = validateRegistrationInput(body.name, body.members)
  } catch (error) {
    throw new ApiError(400, 'invalid_registration', error instanceof Error ? error.message : 'Check the team details.')
  }

  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString()
  try {
    const teamId = await registerTeam({
      name: input.name,
      members: input.members.map((member, index) => ({ ...member, isLeader: index === 0 })),
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt,
    })
    // The opaque cookie is the only session token delivered; it is never included in JSON.
    return json({ ok: true, team: { name: input.name, memberCount: input.members.length } }, { cookies: [sessionCookie(TEAM_COOKIE, token, req)] })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (/already registered|duplicate key|unique/i.test(message)) throw new ApiError(409, 'already_registered', 'That team name or USN is already registered.')
    throw error
  }
})
