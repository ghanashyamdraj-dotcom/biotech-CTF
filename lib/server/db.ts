import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { requireEnv } from './env'

/**
 * The ONLY place that talks to Supabase. It uses the service-role key, which exists on the server alone
 * (never NEXT_PUBLIC_, never sent to the browser). Row Level Security blocks every other key.
 */
let cached: { client: SupabaseClient; fingerprint: string } | undefined

export function db(): SupabaseClient {
  const url = requireEnv('SUPABASE_URL')
  const key = requireEnv('SUPABASE_SERVICE_ROLE_KEY')
  const fingerprint = `${url}|${key}`
  if (!cached || cached.fingerprint !== fingerprint) {
    cached = {
      fingerprint,
      client: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
    }
  }
  return cached.client
}

export class DbError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message)
  }
}

/** Throws a DbError if Supabase reported an error, otherwise returns the data. */
export function unwrap<T>(res: { data: T | null; error: { message: string; code?: string } | null }, what: string): T {
  if (res.error) throw new DbError(`${what}: ${res.error.message}`, res.error.code)
  return res.data as T
}
