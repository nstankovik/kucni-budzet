import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { asPostgres, catId, connect, inTx, makeStatement, makeTx, makeUser } from './db'

const MIG_DIR = new URL('../migrations/', import.meta.url).pathname
const LOCAL_SEED = new URL('../../dev/seed.local.sql', import.meta.url).pathname
const EXAMPLE_SEED = new URL('../../dev/seed.local.sql.example', import.meta.url).pathname

describe('šema', () => {
  it('ima sve tabele iz plana', async () => {
    const c = await connect()
    const r = await c.query(`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`)
    await c.end()
    const names = r.rows.map((x) => x.table_name).sort()
    expect(names).toEqual(expect.arrayContaining([
      'bank_accounts', 'bills', 'cards', 'cash_allocations', 'categories', 'cheques', 'coverage_months',
      'locations', 'payees', 'profiles', 'rules', 'statement_files', 'statements', 'transaction_splits', 'transactions',
    ]))
  })

  it('daje novom korisniku profil sa ulogom member', () => inTx(async (c) => {
    const id = await makeUser(c)
    const r = await c.query('select role from profiles where id = $1', [id])
    expect(r.rows[0].role).toBe('member')
  }))

  it('odbija podelu čiji zbir nije jednak iznosu', () => inTx(async (c) => {
    const tx = await makeTx(c, { amount: -10000, amount_rsd: -10000 })
    await c.query('insert into transaction_splits (transaction_id, location_id, amount_rsd) values ($1,1,-6000),($1,2,-3000)', [tx])
    await expect(c.query('set constraints all immediate')).rejects.toThrow(/Zbir podele/)
  }))

  it('prihvata podelu čiji je zbir jednak iznosu', () => inTx(async (c) => {
    const tx = await makeTx(c, { amount: -10000, amount_rsd: -10000 })
    await c.query('insert into transaction_splits (transaction_id, location_id, amount_rsd) values ($1,1,-5000),($1,2,-5000)', [tx])
    await expect(c.query('set constraints all immediate')).resolves.toBeDefined()
  }))

  it('dozvoljava uklanjanje svih podela', () => inTx(async (c) => {
    const tx = await makeTx(c, { amount: -10000, amount_rsd: -10000 })
    await c.query('insert into transaction_splits (transaction_id, location_id, amount_rsd) values ($1,1,-5000),($1,2,-5000)', [tx])
    await c.query('set constraints all immediate')
    await c.query('delete from transaction_splits where transaction_id = $1', [tx])
    await expect(c.query('set constraints all immediate')).resolves.toBeDefined()
  }))

  it('odbija promenu iznosa podeljene transakcije bez promene podela', () => inTx(async (c) => {
    const tx = await makeTx(c, { amount: -10000, amount_rsd: -10000 })
    await c.query('insert into transaction_splits (transaction_id, location_id, amount_rsd) values ($1,1,-5000),($1,2,-5000)', [tx])
    await c.query('set constraints all immediate')
    await c.query('set constraints all deferred')
    await c.query('update transactions set amount = -12000, amount_rsd = -12000 where id = $1', [tx])
    await expect(c.query('set constraints all immediate')).rejects.toThrow(/Zbir podele/)
  }))

  it('briše podele kada transakcija prestane da bude rashod', () => inTx(async (c) => {
    const tx = await makeTx(c, { amount: -10000, amount_rsd: -10000 })
    await c.query('insert into transaction_splits (transaction_id, location_id, amount_rsd) values ($1,1,-5000),($1,2,-5000)', [tx])
    await c.query('set constraints all immediate')
    await c.query(`update transactions set class = 'internal' where id = $1`, [tx])
    await c.query('set constraints all immediate')
    const r = await c.query('select count(*)::int as n from transaction_splits where transaction_id = $1', [tx])
    expect(r.rows[0].n).toBe(0)
  }))

  it('odbija drugi red sa istim ključem duplikata', () => inTx(async (c) => {
    await makeTx(c, { dedupe_key: 'aik:rsd:1' })
    await expect(makeTx(c, { dedupe_key: 'aik:rsd:1' })).rejects.toThrow(/duplicate key/)
  }))

  it('beleži mesec pokrivenosti za dinarski izvod, a za devizni ne', () => inTx(async (c) => {
    await makeStatement(c, 'RSD', '2031-02-01', '2031-02-28')
    await makeStatement(c, 'EUR', '2031-03-01', '2031-03-31')
    const r = await c.query(`select month::text from coverage_months where month >= '2031-01-01' order by month`)
    expect(r.rows.map((x) => x.month)).toEqual(['2031-02-01'])
  }))
})

describe('okidači za autora i vraćanje', () => {
  async function claims(c: Awaited<ReturnType<typeof connect>>, sub: string) {
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub, role: 'authenticated', aal: 'aal2' })])
  }

  it('upisuje stvarnog autora bez obzira na prosleđen created_by', () => inTx(async (c) => {
    const a = await makeUser(c); const b = await makeUser(c)
    await claims(c, a)
    const r = await c.query(
      `insert into bills (category_id, location_id, period, amount_due, status, source, created_by)
       values ($1, 1, '2026-12-01', 4549, 'neplacen', 'rucno', $2) returning created_by`, [await catId(c, 'Internet i TV'), b])
    expect(r.rows[0].created_by).toBe(a)
  }))

  it('čuva created_by i source pri izmeni i upisuje ko menja', () => inTx(async (c) => {
    const a = await makeUser(c); const b = await makeUser(c)
    await claims(c, a)
    const ins = await c.query(
      `insert into bills (category_id, location_id, period, amount_due, status, source)
       values ($1, 1, '2026-12-01', 4549, 'neplacen', 'rucno') returning id`, [await catId(c, 'Internet i TV')])
    await claims(c, b)
    const r = await c.query(
      `update bills set amount_paid = 4549, status = 'placen', created_by = $2, source = 'excel' where id = $1
       returning created_by, updated_by, source`, [ins.rows[0].id, b])
    expect(r.rows[0]).toEqual({ created_by: a, updated_by: b, source: 'rucno' })
  }))

  it('dozvoljava prelaz izvora rucno → izvod samo uz izvod', () => inTx(async (c) => {
    const tx = await makeTx(c, { source: 'rucno' })
    const bad = await c.query(`update transactions set source = 'izvod' where id = $1 returning source`, [tx])
    expect(bad.rows[0].source).toBe('rucno')
    const st = await makeStatement(c, 'RSD', '2032-02-01', '2032-02-29')
    const ok = await c.query(`update transactions set source = 'izvod', statement_id = $2 where id = $1 returning source`, [tx, st])
    expect(ok.rows[0].source).toBe('izvod')
  }))

  it('odbija vraćanje i svaku izmenu reda obrisanog pre više od 30 dana', () => inTx(async (c) => {
    const ins = await c.query(
      `insert into bills (category_id, location_id, period, amount_due, status, source, deleted_at)
       values ($1, 1, '2026-10-01', 1000, 'neplacen', 'rucno', now() - interval '31 days') returning id`, [await catId(c, 'Voda')])
    await c.query('savepoint s')
    await expect(c.query('update bills set deleted_at = null where id = $1', [ins.rows[0].id])).rejects.toThrow(/Rok za vraćanje/)
    await c.query('rollback to savepoint s')
    await expect(c.query('update bills set deleted_at = now() where id = $1', [ins.rows[0].id])).rejects.toThrow(/Rok za vraćanje/)
  }))
})

describe('početni podaci', () => {
  it('ima tačno tri lokacije', async () => {
    const c = await connect()
    const r = await c.query('select id, code, name from locations order by id')
    await c.end()
    expect(r.rows).toEqual([
      { id: 1, code: 'valjevo', name: 'Valjevo' },
      { id: 2, code: 'vranje', name: 'Vranje' },
      { id: 3, code: 'zajednicko', name: 'Zajedničko' },
    ])
  })

  it('ima 27 kategorija sa ispravnom vrstom', async () => {
    const c = await connect()
    const r = await c.query('select name, kind from categories')
    await c.end()
    const kind = Object.fromEntries(r.rows.map((x) => [x.name, x.kind]))
    expect(r.rows).toHaveLength(27)
    expect(kind).toMatchObject({
      Plata: 'prihod', Grejanje: 'opex_fiksni', Struja: 'opex_varijabilni', 'Registracija auta': 'povremeni',
      'Gotovina (bankomat)': 'gotovina', 'Bankarske naknade': 'bankarski', 'Interni prenos': 'interni', 'Za razvrstavanje': 'ostalo',
    })
  })

  it('ima primaoce sa fiksnom lokacijom', async () => {
    const c = await connect()
    const r = await c.query('select p.name, l.code from payees p left join locations l on l.id = p.default_location_id')
    await c.end()
    const loc = Object.fromEntries(r.rows.map((x) => [x.name, x.code]))
    expect(loc).toMatchObject({
      'JKP Toplana Valjevo': 'valjevo', 'JKP Vidrak': 'valjevo', 'JKP Vodovod Valjevo': 'valjevo', SBB: 'valjevo',
      'JKP Komrad': 'vranje', 'JP Vodovod Vranje': 'vranje', 'EPS AD Beograd': null,
    })
  })

  it.skipIf(!existsSync(LOCAL_SEED))('ne sadrži lične podatke u migracijama', () => {
    const sql = readdirSync(MIG_DIR).map((f) => readFileSync(MIG_DIR + f, 'utf8')).join('\n')
    expect(sql).not.toMatch(/\d{3}-\d{10,13}-\d{2}/)
    expect(sql).not.toMatch(/105\d{15}/)
    const personal = [...readFileSync(LOCAL_SEED, 'utf8').matchAll(/--\s*licno:\s*(.+)$/gm)].map((m) => m[1].trim())
    for (const word of personal) expect(sql.toLowerCase()).not.toContain(word.toLowerCase())
  })

  it('primenjuje obrazac ličnih podataka', () => inTx(async (c) => {
    await asPostgres(c)
    await c.query('savepoint s')
    await c.query('delete from cards'); await c.query('delete from bank_accounts')
    await c.query(readFileSync(EXAMPLE_SEED, 'utf8'))
    const acc = await c.query('select count(*)::int as n from bank_accounts')
    const cards = await c.query('select k.last4, l.code from cards k join locations l on l.id = k.default_location_id order by last4')
    expect(acc.rows[0].n).toBe(2)
    expect(cards.rows).toEqual([{ last4: '1682', code: 'vranje' }, { last4: '6429', code: 'valjevo' }])
  }))
})

describe('ček lista: automatsko vezivanje računa', () => {
  it('nov račun dobija stavku ček liste po lokaciji i kategoriji', () => inTx(async (c) => {
    await asPostgres(c)
    const r = await c.query(`insert into bills (category_id, location_id, period, amount_due, status, source)
      values ((select id from categories where name='Grejanje'), 1, '2031-01-01', 5000, 'neplacen', 'rucno') returning checklist_item_id`)
    const [item] = (await c.query(`select id from checklist_items where location_id = 1 and name = 'Toplana'`)).rows
    expect(r.rows[0].checklist_item_id).toBe(item.id)
  }))

  it('promena lokacije prebacuje račun na stavku druge lokacije; bez stavke ostaje prazno', () => inTx(async (c) => {
    await asPostgres(c)
    const { rows: [b] } = await c.query(`insert into bills (category_id, location_id, period, amount_due, status, source)
      values ((select id from categories where name='Voda'), 1, '2031-01-01', 900, 'neplacen', 'rucno') returning id`)
    const { rows: [v] } = await c.query(`update bills set location_id = 2 where id = $1 returning checklist_item_id`, [b.id])
    expect(v.checklist_item_id).toBe((await c.query(`select id from checklist_items where location_id = 2 and name = 'Voda'`)).rows[0].id)
    const { rows: [z] } = await c.query(`update bills set location_id = 3 where id = $1 returning checklist_item_id`, [b.id])
    expect(z.checklist_item_id).toBeNull()
  }))
})
