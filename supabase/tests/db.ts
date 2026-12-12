// Pomoćne funkcije za testove baze: veza kao postgres i izvršavanje kao određena uloga sa JWT tvrdnjama.
import pg from 'pg'
import { config } from 'dotenv'
import { randomUUID } from 'node:crypto'

config({ path: new URL('../../dev/.env.local', import.meta.url).pathname })

export async function connect(): Promise<pg.Client> {
  const c = new pg.Client({
    host: '127.0.0.1', port: 5432, database: 'kucni_budzet', user: 'postgres', password: process.env.PG_PASSWORD,
  })
  await c.connect()
  return c
}

/** Svaki test radi u svojoj transakciji koja se na kraju poništava. */
export async function inTx<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = await connect()
  try {
    await c.query('begin')
    return await fn(c)
  } finally {
    await c.query('rollback').catch(() => {})
    await c.end()
  }
}

export type Role = 'anon' | 'authenticated' | 'service_role'

/** Postavlja ulogu i JWT tvrdnje do kraja transakcije (kao PostgREST). */
export async function asRole(c: pg.Client, role: Role, sub?: string, aal = 'aal2') {
  await c.query(`set local role ${role}`)
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [
    JSON.stringify({ sub, role, aal }),
  ])
}

export async function asPostgres(c: pg.Client) {
  await c.query('reset role')
  await c.query(`select set_config('request.jwt.claims', '', true)`)
}

/** Pravi korisnika u auth.users (okidač pravi profil). */
export async function makeUser(c: pg.Client, email = `${randomUUID()}@test`): Promise<string> {
  const id = randomUUID()
  await c.query(
    `insert into auth.users (id, email, raw_user_meta_data, aud, role) values ($1, $2, '{}'::jsonb, 'authenticated', 'authenticated')`,
    [id, email],
  )
  return id
}

export async function makeAdmin(c: pg.Client): Promise<string> {
  const id = await makeUser(c)
  await c.query(`update profiles set role = 'admin' where id = $1`, [id])
  return id
}

export async function catId(c: pg.Client, name: string): Promise<number> {
  const r = await c.query('select id from categories where name = $1', [name])
  if (!r.rows[0]) throw new Error(`Nema kategorije ${name}`)
  return r.rows[0].id
}

/** Upisuje transakciju sa razumnim podrazumevanim vrednostima. */
export async function makeTx(c: pg.Client, o: Partial<Record<string, unknown>> = {}): Promise<number> {
  const row = {
    booked_on: '2026-02-10', amount: -1000, amount_rsd: -1000, kind: 'kartica', location_id: 1,
    class: 'expense', source: 'izvod', ...o,
  }
  const keys = Object.keys(row)
  const r = await c.query(
    `insert into transactions (${keys.join(',')}) values (${keys.map((_, i) => `$${i + 1}`).join(',')}) returning id`,
    Object.values(row),
  )
  return r.rows[0].id
}

export async function makeStatement(c: pg.Client, currency: 'RSD' | 'EUR', from: string, to: string): Promise<number> {
  const acc = await c.query(
    `insert into bank_accounts (number, currency, label) values ($1, $2, 'test') returning id`,
    [`TEST-${currency}-${randomUUID().slice(0, 8)}`, currency],
  )
  const st = await c.query(
    `insert into statements (bank_account_id, number, period_from, period_to, opening, closing)
     values ($1, 1, $2, $3, 0, 0) returning id`,
    [acc.rows[0].id, from, to],
  )
  return st.rows[0].id
}
