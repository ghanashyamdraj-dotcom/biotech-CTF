/**
 * A tiny PostgREST look-alike running on PGlite (an embedded Postgres), so the whole app - including the real
 * SQL migration and the real @supabase/supabase-js client - can be run and tested WITHOUT a Supabase account.
 *
 *   - used by `npm run dev:local`  (persistent data in .data/pglite)
 *   - used by the Vitest API tests (in memory)
 *
 * It implements only the part of the Supabase REST API this app uses: select / insert / update / delete with
 * eq neq gt gte lt lte in is filters, order, limit, offset, count, single(), upsert, and rpc().
 * Like Supabase it REFUSES an UPDATE or DELETE that has no filter (pg_safeupdate).
 * It is a development tool - production talks to real Supabase.
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'

export interface MockSupabase {
  url: string
  pg: PGlite
  close: () => Promise<void>
}

const IDENT = /^[a-z_][a-z0-9_]*$/

class HttpError extends Error {
  constructor(
    public status: number,
    public body: Record<string, unknown>,
  ) {
    super(String(body.message))
  }
}
const bad = (message: string, code = 'PGRST100') => new HttpError(400, { code, details: null, hint: null, message })

function ident(name: string): string {
  if (!IDENT.test(name)) throw bad(`invalid identifier "${name}"`)
  return `"${name}"`
}

/**
 * Create the three Supabase roles (with Supabase's default privileges, which hand every new table/function to
 * anon, authenticated and service_role) and run every supabase/migrations/*.sql file.
 * Mirroring those defaults matters: it proves the migration's REVOKEs really lock the public roles out.
 */
export async function applyMigrations(pg: PGlite, dir = path.join(process.cwd(), 'supabase', 'migrations')): Promise<void> {
  await pg.exec(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
    end $$;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `)
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await pg.exec(fs.readFileSync(path.join(dir, file), 'utf8'))
  }
}

// ---------------------------------------------------------------------------------------------------------

interface Meta {
  /** table -> column -> sql type used for casts */
  columns: Map<string, Map<string, string>>
  functions: Map<string, { names: string[]; types: string[]; returnsVoid: boolean; returnsSet: boolean }>
}

async function loadMeta(pg: PGlite): Promise<Meta> {
  const cols = await pg.query<{ table_name: string; column_name: string; udt_name: string }>(
    `select table_name, column_name, udt_name from information_schema.columns where table_schema = 'public'`,
  )
  const columns = new Map<string, Map<string, string>>()
  for (const r of cols.rows) {
    if (!columns.has(r.table_name)) columns.set(r.table_name, new Map())
    const type = r.udt_name.startsWith('_') ? `${r.udt_name.slice(1)}[]` : r.udt_name
    columns.get(r.table_name)!.set(r.column_name, type)
  }
  const fns = await pg.query<{ name: string; names: string[] | null; types: string[] | null; rettype: string; retset: boolean }>(
    `select p.proname as name, p.proargnames as names,
            (select array_agg(format_type(t, null) order by i)
               from unnest(string_to_array(p.proargtypes::text, ' ')::oid[]) with ordinality as u(t, i)) as types,
            format_type(p.prorettype, null) as rettype, p.proretset as retset
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'`,
  )
  const functions = new Map<string, { names: string[]; types: string[]; returnsVoid: boolean; returnsSet: boolean }>()
  for (const f of fns.rows) {
    functions.set(f.name, { names: f.names ?? [], types: f.types ?? [], returnsVoid: f.rettype === 'void', returnsSet: f.retset })
  }
  return { columns, functions }
}

function pgArrayLiteral(items: unknown[]): string {
  const q = (v: unknown) =>
    v === null ? 'NULL' : `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
  return `{${items.map(q).join(',')}}`
}

function toParam(v: unknown): string | null {
  if (v === null || v === undefined) return null
  if (Array.isArray(v)) return pgArrayLiteral(v)
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

const OPS: Record<string, string> = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'])

function parseInList(raw: string): string[] {
  const inner = raw.replace(/^\(/, '').replace(/\)$/, '')
  if (inner === '') return []
  const out: string[] = []
  const re = /"((?:[^"\\]|\\.)*)"|([^,]+)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(inner))) out.push(m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : m[2])
  return out
}

function buildWhere(table: string, params: URLSearchParams, meta: Meta, values: (string | string[] | null)[]): string {
  const clauses: string[] = []
  const types = meta.columns.get(table)!
  for (const [key, raw] of params) {
    if (RESERVED.has(key)) continue
    const type = types.get(key)
    if (!type) throw bad(`column "${key}" does not exist on ${table}`, '42703')
    const dot = raw.indexOf('.')
    if (dot < 0) throw bad(`bad filter ${key}=${raw}`)
    const op = raw.slice(0, dot)
    const val = raw.slice(dot + 1)
    const col = ident(key)
    if (op in OPS) {
      values.push(val)
      clauses.push(`${col} ${OPS[op]} $${values.length}::text::${type}`)
    } else if (op === 'is') {
      if (!['null', 'true', 'false'].includes(val)) throw bad(`bad filter ${key}=${raw}`)
      clauses.push(`${col} is ${val}`)
    } else if (op === 'in') {
      values.push(parseInList(val))
      clauses.push(`${col}::text = any($${values.length}::text[])`)
    } else {
      throw bad(`filter operator "${op}" is not supported by the mock`)
    }
  }
  return clauses.length ? ` where ${clauses.join(' and ')}` : ''
}

function buildOrder(raw: string | null, table: string, meta: Meta): string {
  if (!raw) return ''
  const parts = raw.split(',').map((item) => {
    const [col, ...mods] = item.split('.')
    if (!meta.columns.get(table)!.has(col)) throw bad(`order column "${col}" does not exist`, '42703')
    let sql = ident(col)
    for (const m of mods) {
      if (m === 'asc' || m === 'desc') sql += ` ${m}`
      else if (m === 'nullsfirst') sql += ' nulls first'
      else if (m === 'nullslast') sql += ' nulls last'
      else throw bad(`bad order modifier "${m}"`)
    }
    return sql
  })
  return ` order by ${parts.join(', ')}`
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function send(res: http.ServerResponse, status: number, body?: unknown, headers: Record<string, string> = {}) {
  const payload = body === undefined ? '' : JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers })
  res.end(payload)
}

function sendError(res: http.ServerResponse, e: unknown) {
  if (e instanceof HttpError) return send(res, e.status, e.body)
  const err = e as { code?: string; message?: string; detail?: string; hint?: string }
  const code = err.code ?? 'XX000'
  const status = code === '23505' || code === '23503' ? 409 : code === '42501' ? 403 : 400
  send(res, status, { code, details: err.detail ?? null, hint: err.hint ?? null, message: err.message ?? String(e) })
}

async function handleTable(pg: PGlite, meta: Meta, table: string, req: http.IncomingMessage, url: URL, res: http.ServerResponse) {
  if (!meta.columns.has(table)) {
    meta = await loadMeta(pg)
  }
  if (!meta.columns.has(table)) throw new HttpError(404, { code: 'PGRST205', details: null, hint: null, message: `Could not find the table 'public.${table}' in the schema cache` })
  const method = req.method ?? 'GET'
  const prefer = String(req.headers.prefer ?? '')
  const wantsRows = /return=representation/.test(prefer)
  const wantsCount = /count=exact/.test(prefer)
  const single = String(req.headers.accept ?? '').includes('application/vnd.pgrst.object+json')
  const tbl = ident(table)
  const values: (string | string[] | null)[] = []

  const finish = (rows: unknown[], status: number, extra: Record<string, string> = {}) => {
    if (single) {
      if (rows.length !== 1) {
        throw new HttpError(406, { code: 'PGRST116', details: `The result contains ${rows.length} rows`, hint: null, message: 'Cannot coerce the result to a single JSON object' })
      }
      return send(res, status, rows[0], extra)
    }
    return send(res, status, rows, extra)
  }

  if (method === 'GET' || method === 'HEAD') {
    const select = url.searchParams.get('select') ?? '*'
    if (/[()]/.test(select)) throw bad('embedded resources are not supported by the mock')
    const cols = select === '*' ? '*' : select.split(',').map((c) => ident(c.trim())).join(', ')
    const where = buildWhere(table, url.searchParams, meta, values)
    const order = buildOrder(url.searchParams.get('order'), table, meta)
    let limit = url.searchParams.get('limit')
    let offset = url.searchParams.get('offset')
    const range = /^(\d+)-(\d+)$/.exec(String(req.headers.range ?? ''))
    if (range) {
      offset = range[1]
      limit = String(Number(range[2]) - Number(range[1]) + 1)
    }
    const paging = `${limit ? ` limit ${Number(limit) | 0}` : ''}${offset ? ` offset ${Number(offset) | 0}` : ''}`
    const headers: Record<string, string> = {}
    let total: number | null = null
    if (wantsCount) {
      const c = await pg.query<{ n: number }>(`select count(*)::int as n from public.${tbl}${where}`, values)
      total = c.rows[0].n
    }
    if (method === 'HEAD') {
      headers['Content-Range'] = `*/${total ?? '*'}`
      res.writeHead(200, headers)
      return res.end()
    }
    const r = await pg.query<{ rows: unknown[] }>(
      `select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) as rows from (select ${cols} from public.${tbl}${where}${order}${paging}) t`,
      values,
    )
    const rows = r.rows[0].rows
    if (total !== null) headers['Content-Range'] = rows.length ? `${Number(offset ?? 0)}-${Number(offset ?? 0) + rows.length - 1}/${total}` : `*/${total}`
    return finish(rows, 200, headers)
  }

  if (method === 'POST') {
    const parsed = JSON.parse((await readBody(req)) || 'null')
    const list: Record<string, unknown>[] = Array.isArray(parsed) ? parsed : [parsed]
    if (list.length === 0) return send(res, 201, wantsRows ? [] : undefined)
    const cols = [...new Set(list.flatMap((o) => Object.keys(o)))]
    for (const c of cols) if (!meta.columns.get(table)!.has(c)) throw bad(`column "${c}" does not exist on ${table}`, 'PGRST204')
    const colSql = cols.map(ident).join(', ')
    values.push(JSON.stringify(list))
    let conflict = ''
    const onConflict = url.searchParams.get('on_conflict')
    if (/resolution=ignore-duplicates/.test(prefer)) {
      conflict = ` on conflict${onConflict ? ` (${onConflict.split(',').map(ident).join(', ')})` : ''} do nothing`
    } else if (/resolution=merge-duplicates/.test(prefer) && onConflict) {
      const keys = onConflict.split(',')
      const updates = cols.filter((c) => !keys.includes(c)).map((c) => `${ident(c)} = excluded.${ident(c)}`)
      conflict = ` on conflict (${keys.map(ident).join(', ')}) ${updates.length ? `do update set ${updates.join(', ')}` : 'do nothing'}`
    }
    const r = await pg.query<{ rows: unknown[] }>(
      `with ins as (insert into public.${tbl} as t (${colSql}) select ${colSql} from jsonb_populate_recordset(null::public.${tbl}, $1::text::jsonb)${conflict} returning to_jsonb(t) as j)
       select coalesce(jsonb_agg(j), '[]'::jsonb) as rows from ins`,
      values,
    )
    return wantsRows ? finish(r.rows[0].rows, 201) : send(res, 201)
  }

  if (method === 'PATCH' || method === 'DELETE') {
    const filters = [...url.searchParams.keys()].filter((k) => !RESERVED.has(k))
    if (filters.length === 0) {
      throw new HttpError(400, { code: '21000', details: null, hint: null, message: `${method === 'PATCH' ? 'UPDATE' : 'DELETE'} requires a WHERE clause` })
    }
    if (method === 'PATCH') {
      const body = JSON.parse((await readBody(req)) || '{}') as Record<string, unknown>
      const cols = Object.keys(body)
      if (cols.length === 0) return send(res, 204)
      for (const c of cols) if (!meta.columns.get(table)!.has(c)) throw bad(`column "${c}" does not exist on ${table}`, 'PGRST204')
      values.push(JSON.stringify(body))
      const bodyParam = values.length
      const where = buildWhere(table, url.searchParams, meta, values)
      const setSql = cols.map(ident)
      const r = await pg.query<{ rows: unknown[] }>(
        `with upd as (update public.${tbl} as t set (${setSql.join(', ')}) = (select ${setSql.map((c) => `r.${c}`).join(', ')} from jsonb_populate_record(null::public.${tbl}, $${bodyParam}::text::jsonb) r)${where} returning to_jsonb(t) as j)
         select coalesce(jsonb_agg(j), '[]'::jsonb) as rows from upd`,
        values,
      )
      return wantsRows ? finish(r.rows[0].rows, 200) : send(res, 204)
    }
    const where = buildWhere(table, url.searchParams, meta, values)
    const r = await pg.query<{ rows: unknown[] }>(
      `with del as (delete from public.${tbl} as t${where} returning to_jsonb(t) as j) select coalesce(jsonb_agg(j), '[]'::jsonb) as rows from del`,
      values,
    )
    return wantsRows ? finish(r.rows[0].rows, 200) : send(res, 204)
  }

  throw new HttpError(405, { code: 'PGRST', details: null, hint: null, message: `method ${method} not allowed` })
}

async function handleRpc(pg: PGlite, meta: Meta, name: string, req: http.IncomingMessage, res: http.ServerResponse) {
  if (!meta.functions.has(name)) {
    meta = await loadMeta(pg)
  }
  const fn = meta.functions.get(name)
  if (!fn) throw new HttpError(404, { code: 'PGRST202', details: null, hint: null, message: `Could not find the function public.${name} in the schema cache` })
  const body = JSON.parse((await readBody(req)) || '{}') as Record<string, unknown>
  const values: (string | null)[] = []
  const args: string[] = []
  for (const [key, val] of Object.entries(body)) {
    const idx = fn.names.indexOf(key)
    if (idx < 0) throw bad(`function ${name} has no argument "${key}"`, 'PGRST202')
    const type = fn.types[idx]
    values.push(type === 'jsonb' ? JSON.stringify(val) : toParam(val))
    args.push(`${ident(key)} => $${values.length}::text::${type}`)
  }
  const call = `public.${ident(name)}(${args.join(', ')})`
  if (fn.returnsVoid) {
    await pg.query(`select ${call}`, values)
    return send(res, 204)
  }
  const sql = fn.returnsSet
    ? `select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) as result from ${call} t`
    : `select to_jsonb(${call}) as result`
  const r = await pg.query<{ result: unknown }>(sql, values)
  return send(res, 200, r.rows[0].result)
}

/** Start the mock. `dataDir` = folder for persistent data; omit it for an in-memory database. */
export async function startMockSupabase(options: { port?: number; dataDir?: string } = {}): Promise<MockSupabase> {
  if (options.dataDir) fs.mkdirSync(path.dirname(options.dataDir), { recursive: true }) // PGlite creates only the last folder
  const pg = new PGlite(options.dataDir)
  await pg.waitReady
  await applyMigrations(pg)

  // Keep startup diagnostics close to migration application: this is the actual PGlite instance
  // served by dev:local, not a separate schema description or hardcoded mock registry.
  const registrationObjects = await pg.query<{
    function_name: string
    argument_names: string[] | null
    argument_types: string[] | null
    return_type: string
    table_name: string | null
  }>(`
    select p.proname as function_name,
           p.proargnames as argument_names,
           (select array_agg(format_type(t, null) order by i)
              from unnest(string_to_array(p.proargtypes::text, ' ')::oid[]) with ordinality as u(t, i)) as argument_types,
           format_type(p.prorettype, null) as return_type,
           null::text as table_name
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'register_team'
    union all
    select null, null, null, null, table_name
      from information_schema.tables
     where table_schema = 'public'
     order by function_name nulls first, table_name nulls last
  `)
  const registrationFunction = registrationObjects.rows.find((row) => row.function_name === 'register_team')
  const registrationTables = registrationObjects.rows.filter((row) => row.table_name).map((row) => row.table_name)
  console.log('[mock-supabase] register_team:', registrationFunction ? JSON.stringify(registrationFunction) : 'ABSENT')
  console.log('[mock-supabase] registration tables:', registrationTables.join(', ') || 'ABSENT')
  let meta = await loadMeta(pg)
  console.log('[mock-supabase] meta.functions.has(register_team):', meta.functions.has('register_team'))
  if (!registrationFunction || !meta.functions.has('register_team')) {
    throw new Error('PGlite registration schema verification failed: register_team is not discoverable after migrations')
  }

  const server = http.createServer((req, res) => {
    void (async () => {
      try {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const m = /^\/rest\/v1\/(.+)$/.exec(url.pathname)
        if (!m) return send(res, 404, { message: 'not found' })
        const target = decodeURIComponent(m[1])
        const rpcName = target.startsWith('rpc/') ? target.slice(4) : null
        if ((rpcName && !meta.functions.has(rpcName)) || (!rpcName && !meta.columns.has(target))) meta = await loadMeta(pg)
        if (rpcName) return await handleRpc(pg, meta, rpcName, req, res)
        return await handleTable(pg, meta, target, req, url, res)
      } catch (e) {
        sendError(res, e)
      }
    })()
  })
  await new Promise<void>((resolve) => server.listen(options.port ?? 0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }

  return {
    url: `http://127.0.0.1:${port}`,
    pg,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()))
      await pg.close()
    },
  }
}
