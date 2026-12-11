import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Client } from 'pg'

const DB_URL = process.env.SUPABASE_DB_URL
const MESSAGE = 'Email is not approved for early access'
const migration = (name: string) => join(__dirname, '../migrations', name)

// Every test runs in its own transaction that applies the 0062 + 0063 SQL from
// disk and is rolled back, so the (possibly shared) database is never modified.
describe.skipIf(!DB_URL)('hook_require_approved_waitlist', () => {
  let client: Client

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL })
    await client.connect()
  })
  afterAll(async () => {
    await client.end()
  })
  beforeEach(async () => {
    await client.query('begin')
    await client.query(readFileSync(migration('0062_waitlist_signups.sql'), 'utf8'))
    const gate = migration('0063_waitlist_signup_gate.sql')
    if (existsSync(gate)) await client.query(readFileSync(gate, 'utf8'))
  })
  afterEach(async () => {
    await client.query('rollback')
  })

  const hook = async (user: unknown) => {
    const { rows } = await client.query('select public.hook_require_approved_waitlist($1::jsonb) as r', [
      JSON.stringify({ user }),
    ])
    return rows[0].r
  }
  const insert = (email: string, approved: boolean) =>
    client.query(
      `insert into waitlist_signups (email, name, captcha, approved_at) values ($1, 'T', 'v3', ${approved ? 'now()' : 'null'})`,
      [email],
    )
  const rejection = { error: { http_code: 403, message: MESSAGE } }

  it('allows an approved email regardless of case', async () => {
    await insert('dj@example.test', true)
    expect(await hook({ email: 'DJ@Example.TEST' })).toEqual({})
  })

  it('rejects an unapproved row', async () => {
    await insert('dj@example.test', false)
    expect(await hook({ email: 'dj@example.test' })).toEqual(rejection)
  })

  it('rejects an email with no row', async () => {
    expect(await hook({ email: 'nobody@example.test' })).toEqual(rejection)
  })

  it('rejects null or missing email without raising', async () => {
    expect(await hook({ email: null })).toEqual(rejection)
    expect(await hook({})).toEqual(rejection)
    const { rows } = await client.query(`select public.hook_require_approved_waitlist('{}'::jsonb) as r`)
    expect(rows[0].r).toEqual(rejection)
  })

  // `postgres` cannot `set role supabase_auth_admin` locally, so check its grants directly.
  it('grants supabase_auth_admin execute on the hook and select on the table', async () => {
    const { rows } = await client.query(
      `select has_function_privilege('supabase_auth_admin', 'public.hook_require_approved_waitlist(jsonb)', 'execute') as fn,
              has_table_privilege('supabase_auth_admin', 'public.waitlist_signups', 'select') as tbl,
              has_schema_privilege('supabase_auth_admin', 'public', 'usage') as sch`,
    )
    expect(rows[0]).toEqual({ fn: true, tbl: true, sch: true })
  })

  it('denies execute to anon', async () => {
    await client.query('set local role anon')
    await expect(hook({ email: 'dj@example.test' })).rejects.toThrow(/permission denied/)
  })

  it('keeps approved_at when the signup upsert re-runs', async () => {
    await insert('dj@example.test', true)
    await client.query(
      `insert into waitlist_signups (email, name, captcha, updated_at) values ('dj@example.test', 'New', 'v3', now())
       on conflict (email) do update set name = excluded.name, updated_at = excluded.updated_at`,
    )
    const { rows } = await client.query(`select name, approved_at from waitlist_signups where email = 'dj@example.test'`)
    expect(rows[0].name).toBe('New')
    expect(rows[0].approved_at).not.toBeNull()
  })
})
