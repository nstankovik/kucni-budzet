import { describe, expect, it } from 'vitest'
import type pg from 'pg'
import { asPostgres, asRole, catId, inTx, makeAdmin, makeStatement, makeTx, makeUser } from './db'

const TABLES = [
  'profiles', 'locations', 'categories', 'cards', 'payees', 'rules', 'bank_accounts', 'statements', 'statement_files',
  'coverage_months', 'bills', 'cheques', 'transactions', 'transaction_splits', 'cash_allocations', 'audit_log', 'checklist_items',
]
const VIEWS = ['v_expense_lines', 'v_income_lines']

/** Izvršava upit u savepoint-u da greška ne prekine transakciju testa. */
async function attempt(c: pg.Client, sql: string, params: unknown[] = []) {
  await c.query('savepoint a')
  try {
    const r = await c.query(sql, params)
    await c.query('release savepoint a')
    return { ok: true as const, rows: r.rows, rowCount: r.rowCount ?? 0 }
  } catch (e) {
    await c.query('rollback to savepoint a')
    return { ok: false as const, error: (e as Error).message }
  }
}

async function makeBill(c: pg.Client, o: Record<string, unknown> = {}) {
  const row = { category_id: await catId(c, 'Struja'), location_id: 1, period: '2026-02-01', amount_due: 1000,
    amount_paid: 1000, paid_on: '2026-02-10', status: 'placen', source: 'rucno', ...o }
  const keys = Object.keys(row)
  const r = await c.query(`insert into bills (${keys}) values (${keys.map((_, i) => `$${i + 1}`)}) returning id`, Object.values(row))
  return r.rows[0].id as number
}

async function sumExpense(c: pg.Client, from: string, to: string) {
  const r = await c.query(`select coalesce(sum(amount_rsd), 0)::numeric as s from v_expense_lines where day between $1 and $2`, [from, to])
  return Number(r.rows[0].s)
}

describe('anonimno', () => {
  it('ne vidi nijednu tabelu ni prikaz', () => inTx(async (c) => {
    await asRole(c, 'anon')
    for (const t of [...TABLES, ...VIEWS]) {
      const r = await attempt(c, `select * from ${t} limit 1`)
      expect(r.ok ? r.rows.length : 0, t).toBe(0)
    }
  }))

  it('ne može ništa da upiše', () => inTx(async (c) => {
    const cat = await catId(c, 'Struja')
    await asRole(c, 'anon')
    const b = await attempt(c, `insert into bills (category_id, location_id, period, status, source) values ($1, 1, '2026-01-01', 'neplacen', 'rucno')`, [cat])
    const t = await attempt(c, `insert into transactions (booked_on, amount, amount_rsd, kind, location_id, class, source) values ('2026-01-01', -1, -1, 'rucno', 1, 'expense', 'rucno')`)
    expect(b.ok).toBe(false)
    expect(t.ok).toBe(false)
  }))

  it('nema prava ni na jednu tabelu, prikaz ni funkciju', () => inTx(async (c) => {
    for (const t of [...TABLES, ...VIEWS]) {
      const r = await c.query(`select has_table_privilege('anon', $1, 'select') as p`, [`public.${t}`])
      expect(r.rows[0].p, t).toBe(false)
    }
    const f = await c.query(`select has_function_privilege('anon', 'public.is_admin()', 'execute') as p`)
    expect(f.rows[0].p).toBe(false)
  }))
})

describe('član', () => {
  it('ne vidi bankovne račune ni izvode', () => inTx(async (c) => {
    await makeStatement(c, 'RSD', '2033-02-01', '2033-02-28')
    const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    for (const t of ['bank_accounts', 'statements', 'statement_files']) {
      const r = await c.query(`select count(*)::int as n from ${t}`)
      expect(r.rows[0].n, t).toBe(0)
    }
  }))

  it('vidi samo rashodne transakcije', () => inTx(async (c) => {
    const e = await makeTx(c, { class: 'expense' }); await makeTx(c, { class: 'income', amount: 5, amount_rsd: 5 })
    await makeTx(c, { class: 'internal' })
    const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const r = await c.query('select id, class from transactions')
    expect(r.rows.every((x) => x.class === 'expense')).toBe(true)
    expect(r.rows.map((x) => Number(x.id))).toContain(Number(e))
  }))

  it('ne vidi prihode u prikazu', () => inTx(async (c) => {
    await makeTx(c, { class: 'income', amount: 5, amount_rsd: 5 })
    const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const r = await c.query('select count(*)::int as n from v_income_lines')
    expect(r.rows[0].n).toBe(0)
  }))

  it('vidi mesece pokrivene izvodom', () => inTx(async (c) => {
    await makeStatement(c, 'RSD', '2033-03-01', '2033-03-31')
    const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const r = await c.query(`select month::text from coverage_months where month = '2033-03-01'`)
    expect(r.rows).toHaveLength(1)
  }))

  it('dobija isti zbir rashoda kao administrator', () => inTx(async (c) => {
    await makeStatement(c, 'RSD', '2034-02-01', '2034-02-28')
    await makeTx(c, { booked_on: '2034-02-05', amount: -2000, amount_rsd: -2000 })
    await makeBill(c, { period: '2034-02-01', paid_on: '2034-02-10' })
    const a = await makeAdmin(c); const m = await makeUser(c)
    await asRole(c, 'authenticated', a); const sa = await sumExpense(c, '2034-02-01', '2034-02-28')
    await asPostgres(c)
    await asRole(c, 'authenticated', m); const sm = await sumExpense(c, '2034-02-01', '2034-02-28')
    expect(sa).toBe(-2000)
    expect(sm).toBe(sa)
  }))

  it('dobija isti zbir kad je povezana transakcija obrisana', () => inTx(async (c) => {
    const bill = await makeBill(c, { period: '2035-08-01', paid_on: '2035-08-10', amount_paid: 4000, amount_due: 4000 })
    await makeTx(c, { booked_on: '2035-08-11', amount: -4000, amount_rsd: -4000, bill_id: bill, deleted_at: new Date().toISOString() })
    const a = await makeAdmin(c); const m = await makeUser(c)
    await asRole(c, 'authenticated', a); const sa = await sumExpense(c, '2035-08-01', '2035-08-31')
    await asPostgres(c)
    await asRole(c, 'authenticated', m); const sm = await sumExpense(c, '2035-08-01', '2035-08-31')
    expect(sa).toBe(-4000)
    expect(sm).toBe(sa)
  }))

  it('ne vidi broj bankovnog računa u ključu duplikata', () => inTx(async (c) => {
    await makeTx(c, { dedupe_key: 'aik:rsd:499470103224-3' })
    const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const r = await c.query(`select dedupe_key from transactions where dedupe_key is not null`)
    for (const row of r.rows) expect(row.dedupe_key).toMatch(/^aik:(rsd|eur):/)
  }))

  it('ne može sebi da podigne ulogu', () => inTx(async (c) => {
    const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const r = await attempt(c, `update profiles set role = 'admin' where id = $1`, [m])
    expect(r.ok ? r.rowCount : 0).toBe(0)
    await asPostgres(c)
    const p = await c.query('select role from profiles where id = $1', [m])
    expect(p.rows[0].role).toBe('member')
  }))

  it('može da unese i označi račun kao plaćen', () => inTx(async (c) => {
    const cat = await catId(c, 'Internet i TV'); const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const ins = await c.query(`insert into bills (category_id, location_id, period, amount_due, status, source) values ($1, 1, '2026-12-01', 4549, 'neplacen', 'rucno') returning id`, [cat])
    const upd = await c.query(`update bills set amount_paid = 4549, status = 'placen' where id = $1`, [ins.rows[0].id])
    expect(upd.rowCount).toBe(1)
  }))

  it('ne može da menja transakcije', () => inTx(async (c) => {
    const tx = await makeTx(c); const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const r = await attempt(c, 'update transactions set location_id = 2 where id = $1', [tx])
    expect(r.ok ? r.rowCount : 0).toBe(0)
  }))

  it('može da doda primaoca, ali ne i da ga menja', () => inTx(async (c) => {
    const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const ins = await attempt(c, `insert into payees (name) values ('Majstor Test')`)
    const upd = await attempt(c, `update payees set name = 'X' where name = 'SBB'`)
    expect(ins.ok).toBe(true)
    expect(upd.ok ? upd.rowCount : 0).toBe(0)
  }))

  it('briše i vraća samo svoje račune', () => inTx(async (c) => {
    const cat = await catId(c, 'Voda'); const a = await makeAdmin(c); const m = await makeUser(c)
    await asRole(c, 'authenticated', a)
    const adminBill = (await c.query(`insert into bills (category_id, location_id, period, status, source) values ($1, 1, '2026-12-01', 'neplacen', 'rucno') returning id`, [cat])).rows[0].id
    await asPostgres(c)
    await asRole(c, 'authenticated', m)
    const own = (await c.query(`insert into bills (category_id, location_id, period, status, source) values ($1, 1, '2026-12-01', 'neplacen', 'rucno') returning id`, [cat])).rows[0].id
    const delOwn = await attempt(c, 'update bills set deleted_at = now() where id = $1', [own])
    const delAdmin = await attempt(c, 'update bills set deleted_at = now() where id = $1', [adminBill])
    const restore = await attempt(c, 'update bills set deleted_at = null where id = $1', [own])
    expect(delOwn.ok && delOwn.rowCount).toBe(1)
    expect(delAdmin.ok ? delAdmin.rowCount : 0).toBe(0)
    expect(restore.ok && restore.rowCount).toBe(1)
  }))

  it('vidi ime obrisanog primaoca na starom računu', () => inTx(async (c) => {
    const p = (await c.query(`insert into payees (name, deleted_at) values ('Bivši primalac', now()) returning id`)).rows[0].id
    await makeBill(c, { payee_id: p })
    const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const r = await c.query(`select p.name from bills b join payees p on p.id = b.payee_id where p.id = $1`, [p])
    expect(r.rows[0]?.name).toBe('Bivši primalac')
  }))

  it('ne može da izabere kategoriju prihoda za račun ili raspodelu', () => inTx(async (c) => {
    const plata = await catId(c, 'Plata'); const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const b = await attempt(c, `insert into bills (category_id, location_id, period, status, source) values ($1, 1, '2026-12-01', 'neplacen', 'rucno')`, [plata])
    const ca = await attempt(c, `insert into cash_allocations (day, source_location_id, location_id, category_id, amount_rsd) values ('2026-12-01', 1, 1, $1, 100)`, [plata])
    expect(b.ok).toBe(false)
    expect(ca.ok).toBe(false)
  }))
})

describe('administrator', () => {
  it('vidi sve uz dvostepenu prijavu', () => inTx(async (c) => {
    await makeStatement(c, 'RSD', '2036-02-01', '2036-02-28')
    await makeTx(c, { class: 'income', amount: 5, amount_rsd: 5 })
    const a = await makeAdmin(c)
    await asRole(c, 'authenticated', a, 'aal2')
    const st = await c.query('select count(*)::int as n from statements')
    const inc = await c.query('select count(*)::int as n from v_income_lines')
    expect(st.rows[0].n).toBeGreaterThan(0)
    expect(inc.rows[0].n).toBeGreaterThan(0)
  }))

  it('bez dvostepene prijave ima samo prava člana', () => inTx(async (c) => {
    await makeStatement(c, 'RSD', '2036-03-01', '2036-03-31')
    await makeTx(c, { class: 'income', amount: 5, amount_rsd: 5 })
    const a = await makeAdmin(c)
    await asRole(c, 'authenticated', a, 'aal1')
    const st = await c.query('select count(*)::int as n from statements')
    const inc = await c.query('select count(*)::int as n from v_income_lines')
    expect(st.rows[0].n).toBe(0)
    expect(inc.rows[0].n).toBe(0)
  }))

  it('odbija podelu sa pogrešnim zbirom kroz set_splits', () => inTx(async (c) => {
    const tx = await makeTx(c, { amount: -6000, amount_rsd: -6000 }); const a = await makeAdmin(c)
    await asRole(c, 'authenticated', a)
    await c.query(`select set_splits($1, '[{"location_id":1,"amount_rsd":-1000},{"location_id":2,"amount_rsd":-1000}]'::jsonb)`, [tx])
    await expect(c.query('set constraints all immediate')).rejects.toThrow(/Zbir podele/)
  }))
})

describe('istorija izmena', () => {
  it('beleži izmenu sa starom i novom vrednošću i autorom', () => inTx(async (c) => {
    const tx = await makeTx(c); const a = await makeAdmin(c)
    await asRole(c, 'authenticated', a)
    await c.query('update transactions set location_id = 2 where id = $1', [tx])
    const r = await c.query(`select action, old_row->>'location_id' as o, new_row->>'location_id' as n, changed_by from audit_log
                             where table_name = 'transactions' and row_id = $1 and action = 'UPDATE'`, [String(tx)])
    expect(r.rows[0]).toEqual({ action: 'UPDATE', o: '1', n: '2', changed_by: a })
  }))

  it('ne može se menjati ni od strane administratora ni člana', () => inTx(async (c) => {
    await makeTx(c)
    const a = await makeAdmin(c); const m = await makeUser(c)
    for (const who of [a, m]) {
      await asPostgres(c)
      await asRole(c, 'authenticated', who)
      expect((await attempt(c, `insert into audit_log (table_name, row_id, action) values ('x', '1', 'INSERT')`)).ok).toBe(false)
      expect((await attempt(c, `update audit_log set row_id = '0'`)).ok).toBe(false)
      expect((await attempt(c, `delete from audit_log`)).ok).toBe(false)
    }
    const t = await c.query(`select has_table_privilege('authenticated', 'public.audit_log', 'truncate') as p`)
    expect(t.rows[0].p).toBe(false)
  }))

  it('članu prikazuje samo istoriju rashoda', () => inTx(async (c) => {
    const e = await makeTx(c, { class: 'expense' }); const i = await makeTx(c, { class: 'income', amount: 5, amount_rsd: 5 })
    const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const r = await c.query(`select row_id from audit_log where table_name = 'transactions'`)
    const ids = r.rows.map((x) => x.row_id)
    expect(ids).toContain(String(e))
    expect(ids).not.toContain(String(i))
  }))

  it('ne otkriva stari red prihoda kad postane rashod', () => inTx(async (c) => {
    const i = await makeTx(c, { class: 'income', amount: 5, amount_rsd: 5 })
    await c.query(`update transactions set class = 'expense', amount = -5, amount_rsd = -5 where id = $1`, [i])
    const m = await makeUser(c)
    await asRole(c, 'authenticated', m)
    const r = await c.query(`select action from audit_log where table_name = 'transactions' and row_id = $1`, [String(i)])
    expect(r.rows.map((x) => x.action)).not.toContain('UPDATE')
  }))
})

describe('prikazi', () => {
  it('daje po red za svaku lokaciju podeljenog troška', () => inTx(async (c) => {
    const tx = await makeTx(c, { booked_on: '2037-01-05', amount: -10000, amount_rsd: -10000 })
    await c.query('insert into transaction_splits (transaction_id, location_id, amount_rsd) values ($1,1,-5000),($1,2,-5000)', [tx])
    const r = await c.query(`select location_id, amount_rsd::numeric from v_expense_lines where transaction_id = $1 order by location_id`, [tx])
    expect(r.rows.map((x) => [x.location_id, Number(x.amount_rsd)])).toEqual([[1, -5000], [2, -5000]])
  }))

  it('ne broji račun u mesecu pokrivenom izvodom', () => inTx(async (c) => {
    await makeStatement(c, 'RSD', '2037-02-01', '2037-02-28')
    const b = await makeBill(c, { period: '2037-02-01', paid_on: '2037-02-10' })
    const r = await c.query('select count(*)::int as n from v_expense_lines where bill_id = $1', [b])
    expect(r.rows[0].n).toBe(0)
  }))

  it('broji račun u mesecu bez izvoda kao negativan iznos', () => inTx(async (c) => {
    const b = await makeBill(c, { period: '2025-10-01', paid_on: '2025-10-14', amount_paid: 10194, amount_due: 10194 })
    const r = await c.query('select amount_rsd::numeric from v_expense_lines where bill_id = $1', [b])
    expect(Number(r.rows[0].amount_rsd)).toBe(-10194)
  }))

  it('ne menja ukupan rashod raspodelom gotovine', () => inTx(async (c) => {
    const hrana = await catId(c, 'Hrana i domaćinstvo'); const got = await catId(c, 'Gotovina (bankomat)')
    await makeTx(c, { booked_on: '2038-02-03', amount: -20000, amount_rsd: -20000, category_id: got, location_id: 1 })
    await c.query(`insert into cash_allocations (day, source_location_id, location_id, category_id, amount_rsd) values ('2038-02-05', 1, 1, $1, 5000)`, [hrana])
    const r = await c.query(`select category_id, sum(amount_rsd)::numeric as s from v_expense_lines where day between '2038-02-01' and '2038-02-28' group by category_id`)
    const by = Object.fromEntries(r.rows.map((x) => [x.category_id, Number(x.s)]))
    expect(by[hrana]).toBe(-5000)
    expect(by[got]).toBe(-15000)
    expect(await sumExpense(c, '2038-02-01', '2038-02-28')).toBe(-20000)
  }))

  it('seli raspodeljenu gotovinu na lokaciju potrošnje', () => inTx(async (c) => {
    const hrana = await catId(c, 'Hrana i domaćinstvo'); const got = await catId(c, 'Gotovina (bankomat)')
    await makeTx(c, { booked_on: '2038-03-03', amount: -20000, amount_rsd: -20000, category_id: got, location_id: 1 })
    await c.query(`insert into cash_allocations (day, source_location_id, location_id, category_id, amount_rsd) values ('2038-03-05', 1, 2, $1, 5000)`, [hrana])
    const r = await c.query(`select location_id, sum(amount_rsd)::numeric as s, bool_or(amount_rsd > 0 and category_id = $1) as pos
                             from v_expense_lines where day between '2038-03-01' and '2038-03-31' group by location_id`, [got])
    const by = Object.fromEntries(r.rows.map((x) => [x.location_id, Number(x.s)]))
    expect(by[1]).toBe(-15000)
    expect(by[2]).toBe(-5000)
  }))
})

describe('ček lista', () => {
  it('ima početne stavke za Valjevo i Vranje', () => inTx(async (c) => {
    const r = await c.query(`select location_id, count(*)::int n from checklist_items where deleted_at is null group by 1 order by 1`)
    expect(r.rows).toEqual([{ location_id: 1, n: 7 }, { location_id: 2, n: 5 }])
  }))

  it('članica čita stavke, ali ne može da ih dodaje ni menja', () => inTx(async (c) => {
    const member = await makeUser(c)
    await asRole(c, 'authenticated', member)
    expect((await attempt(c, 'select id from checklist_items')).rowCount).toBe(12)
    expect((await attempt(c, `insert into checklist_items (location_id, name, category_id) values (1, 'X', 1)`)).ok).toBe(false)
    expect((await attempt(c, `update checklist_items set name = 'Y'`)).rowCount ?? 0).toBe(0)
  }))

  it('administrator dodaje i briše (meko) stavku', () => inTx(async (c) => {
    const admin = await makeAdmin(c)
    await asRole(c, 'authenticated', admin)
    const ins = await attempt(c, `insert into checklist_items (location_id, name, category_id) values (2, 'Grejanje', $1) returning id`, [await catId(c, 'Grejanje')])
    expect(ins.ok).toBe(true)
    const id = (ins as { rows: { id: number }[] }).rows[0].id
    expect((await attempt(c, `update checklist_items set deleted_at = now() where id = $1`, [id])).rowCount).toBe(1)
  }))
})
