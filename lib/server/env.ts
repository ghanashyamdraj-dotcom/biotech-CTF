import 'server-only'

export function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value || !value.trim()) {
    throw new Error(`Missing environment variable ${name}. Copy .env.example to .env.local (and set it in Vercel too).`)
  }
  return value
}

/** Key used to sign login cookies. Must be long enough to be unguessable. */
export function sessionKey(): Uint8Array {
  const secret = requireEnv('SESSION_SECRET')
  if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters long.')
  return new TextEncoder().encode(secret)
}
