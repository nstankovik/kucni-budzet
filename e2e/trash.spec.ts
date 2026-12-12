import { expect, test } from '@playwright/test'
import { db, idOf, insertTx, login, tokenFor } from './helpers'

test.describe.configure({ mode: 'serial' })
async function q(sql: string, params: unknown[] = []) { const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows }
const M = (p: string) => (p === 'desktop' ? '2026-08' : '2026-09')

test('administrator briše transakciju i ona nestaje iz liste i izveštaja', async ({ page }, info) => {
  const m = M(info.project.name)
  const id = await insertTx({ booked_on: `${m}-15`, amount: -4321, counterparty: `ZA BRISANJE ${m}`, dedupe_key: `t19a:${m}` })
  await login(page, 'negovan')
  await page.goto(`/transakcije?mesec=${m}`)
  const row = page.getByRole('listitem').filter({ hasText: `ZA BRISANJE ${m}` })
  await row.getByRole('button', { name: 'Detalji' }).click()
  await page.getByRole('region', { name: 'Detalji transakcije' }).getByRole('button', { name: 'Obriši' }).click()
  await expect(row).toHaveCount(0)
  expect(await q('select 1 from v_expense_lines where transaction_id = $1', [id])).toHaveLength(0)
  await page.goto('/obrisano')
  const item = page.getByRole('listitem').filter({ hasText: `ZA BRISANJE ${m}` })
  await expect(item).toContainText('može se vratiti do')
})

test('vraćena transakcija se vraća u listu sa istom lokacijom i istorijom', async ({ page }, info) => {
  const m = M(info.project.name)
  await login(page, 'negovan')
  await page.goto('/obrisano')
  await page.getByRole('listitem').filter({ hasText: `ZA BRISANJE ${m}` }).getByRole('button', { name: 'Vrati' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: `ZA BRISANJE ${m}` })).toHaveCount(0)
  await page.goto(`/transakcije?mesec=${m}`)
  await expect(page.getByRole('listitem').filter({ hasText: `ZA BRISANJE ${m}` })).toBeVisible()
  const audit = await q(`select count(*)::int n from audit_log where table_name='transactions' and new_row->>'counterparty' = $1 and new_row->>'deleted_at' is null and old_row->>'deleted_at' is not null`, [`ZA BRISANJE ${m}`])
  expect(audit[0].n).toBe(1)
})

test('član briše i vraća svoj račun', async ({ page }, info) => {
  const note = `jasmina brise ${info.project.name}`
  await login(page, 'jasmina')
  await page.goto('/racuni/novi')
  await page.getByLabel('Primalac').selectOption({ label: 'SBB' })
  await page.getByLabel('Mesec').fill('2026-10')
  await page.getByLabel('Zaduženje').fill('100')
  await page.getByLabel('Napomena').fill(note)
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await page.getByLabel('Mesec').fill('2026-10')
  await page.getByRole('listitem').filter({ hasText: note }).getByRole('button', { name: 'Obriši' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: note })).toHaveCount(0)
  await page.goto('/obrisano')
  await page.getByRole('listitem').filter({ hasText: note }).getByRole('button', { name: 'Vrati' }).click()
  await page.goto('/racuni?mesec=2026-10')
  await expect(page.getByRole('listitem').filter({ hasText: note })).toBeVisible()
})

test('član ne može da obriše tuđi račun', async ({ page }, info) => {
  const note = `adminov ${info.project.name}`
  const cat = await idOf(`select id from categories where name='Voda'`)
  const admin = await idOf(`select p.id from profiles p join auth.users u on u.id = p.id where u.email = 'negovan@local'`)
  const bill = await idOf(`insert into bills (category_id, location_id, period, amount_due, status, source, note, created_by) values ($1, 1, '2026-10-01', 500, 'neplacen', 'rucno', $2, $3) returning id`, [cat, note, admin])
  await login(page, 'jasmina')
  await page.goto('/racuni?mesec=2026-10')
  await expect(page.getByRole('listitem').filter({ hasText: note }).getByRole('button', { name: 'Obriši' })).toHaveCount(0)
  const token = await tokenFor('jasmina')
  const r = await fetch(`http://localhost:54321/rest/v1/bills?id=eq.${bill}`, {
    method: 'PATCH', headers: { apikey: process.env.ANON_KEY ?? '', authorization: `Bearer ${token}`, 'content-type': 'application/json', prefer: 'return=representation' },
    body: JSON.stringify({ deleted_at: new Date().toISOString() }),
  })
  expect(r.status === 200 ? await r.json() : []).toEqual([])
  expect((await q('select deleted_at from bills where id = $1', [bill]))[0].deleted_at).toBeNull()
})

test('stavka obrisana pre više od 30 dana se ne može vratiti', async ({ page }, info) => {
  const note = `staro ${info.project.name}`
  const cat = await idOf(`select id from categories where name='Voda'`)
  await q(`insert into bills (category_id, location_id, period, amount_due, status, source, note, deleted_at) values ($1, 1, '2026-09-01', 700, 'neplacen', 'rucno', $2, now() - interval '31 days')`, [cat, note])
  await login(page, 'negovan')
  await page.goto('/obrisano')
  const item = page.getByRole('listitem').filter({ hasText: note })
  await expect(item).toContainText('ne može se vratiti')
  await expect(item.getByRole('button', { name: 'Vrati' })).toBeDisabled()
})

test('obrisan primalac nije u izboru, a stari račun čuva ime', async ({ page }, info) => {
  const name = `Bivši primalac ${info.project.name}`
  const cat = await idOf(`select id from categories where name='Voda'`)
  const p = await idOf(`insert into payees (name, default_category_id, default_location_id) values ($1, $2, 1) returning id`, [name, cat])
  await q(`insert into bills (payee_id, category_id, location_id, period, amount_due, status, source) values ($1, $2, 1, '2026-07-01', 300, 'neplacen', 'rucno')`, [p, cat])
  await login(page, 'negovan')
  await page.goto('/podesavanja/primaoci')
  await page.getByRole('listitem').filter({ hasText: name }).getByRole('button', { name: 'Obriši' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toHaveCount(0)
  await page.goto('/racuni/novi')
  await expect(page.getByLabel('Primalac').locator('option', { hasText: name })).toHaveCount(0)
  await page.goto('/racuni?mesec=2026-07')
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()
})
