export interface RegistrationMember {
  fullName: string
  usn: string
}

export function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

export function normalizeTeamName(value: string): string {
  return normalizeWhitespace(value).toLocaleLowerCase()
}

export function normalizeUsn(value: string): string {
  return normalizeWhitespace(value).toLocaleLowerCase()
}

export function normalizeFullName(value: string): string {
  return normalizeWhitespace(value).toLocaleLowerCase()
}

export function validateRegistrationInput(name: unknown, members: unknown): { name: string; members: RegistrationMember[] } {
  if (typeof name !== 'string') throw new Error('Enter a team name.')
  const normalizedName = normalizeWhitespace(name)
  if (normalizedName.length < 2 || normalizedName.length > 80) throw new Error('Team name must be between 2 and 80 characters.')
  if (!Array.isArray(members) || members.length < 2 || members.length > 4) throw new Error('Register between 2 and 4 team members.')

  const result: RegistrationMember[] = []
  const usns = new Set<string>()
  for (const member of members) {
    if (!member || typeof member !== 'object') throw new Error('Every member needs a full name and USN.')
    const fullName = normalizeWhitespace(String((member as { fullName?: unknown }).fullName ?? ''))
    const usn = normalizeWhitespace(String((member as { usn?: unknown }).usn ?? ''))
    if (fullName.length < 2 || fullName.length > 120) throw new Error('Every full name must be between 2 and 120 characters.')
    if (usn.length < 2 || usn.length > 64) throw new Error('Every USN must be between 2 and 64 characters.')
    const normalizedUsn = normalizeUsn(usn)
    if (usns.has(normalizedUsn)) throw new Error('A USN cannot be registered twice on the same team.')
    usns.add(normalizedUsn)
    result.push({ fullName, usn })
  }
  return { name: normalizedName, members: result }
}
