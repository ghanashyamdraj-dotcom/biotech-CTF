import type { ApiErrorBody } from '@/lib/api-types'

/** Browser-side fetch wrapper. Throws ClientApiError with the server's plain-English message. */
export class ClientApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message)
  }
}

interface Init {
  method?: 'GET' | 'POST' | 'DELETE'
  body?: unknown
}

export async function api<T>(path: string, init: Init = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method: init.method ?? 'GET',
      headers: init.body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
      credentials: 'same-origin',
    })
  } catch {
    throw new ClientApiError(0, 'network', 'Cannot reach the server. Check the Wi-Fi - this page keeps retrying.')
  }
  const text = await res.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const e = (data as ApiErrorBody | null)?.error
    throw new ClientApiError(res.status, e?.code ?? 'error', e?.message ?? `Request failed (${res.status}).`, e ?? {})
  }
  return data as T
}
