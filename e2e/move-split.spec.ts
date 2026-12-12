import { expect, test, type Page } from '@playwright/test'
import { db, idOf, insertTx, login } from './helpers'

test.describe.configure({ mode: 'serial' })
const M = (p: string) => (p === 'desktop' ? '2026-05' : '2026-06')

async function q(sql: string, params: unknown[] = []) {
  const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows
}
async function openMonth(page: Page, month: string) {
  await page.goto(`/transakcije?mesec=${month}`)
  await expect(page.getByRole('heading', { name: 'Transakcije' })).toBeVisible()
}
const row = (page: Page, text: string) => page.getByRole('listitem').filter({ hasText: text })

test('pojedinačno prebacivanje lokacije', async ({ page }, info) => {
  const m = M(info.project.name)
  const id = await insertTx({ booked_on: `${m}-02`, amount: -1500, counterparty: `POJEDINACNO ${m}`, dedupe_key: `t9a:${m}` })
  await login(page, 'negovan'); await openMonth(page, m)
  await row(page, `POJEDINACNO ${m}`).getByLabel('Lokacija').selectOption({ label: 'Vranje' })
  await expect(row(page, `POJEDINACNO ${m}`).getByLabel('Lokacija')).toHaveValue('2')
  await expect.poll(async () => (await q('select location_id, location_source from transactions where id=$1', [id]))[0])
    .toEqual({ location_id: 2, location_source: 'manual' })
  const audit = await q(`select count(*)::int n from audit_log where table_name='transactions' and row_id=$1 and action='UPDATE'`, [String(id)])
  expect(audit[0].n).toBeGreaterThan(0)
})

test('grupno prebacivanje u Zajedničko', async ({ page }, info) => {
  const m = M(info.project.name)
  const ids = [] as number[]
  for (const i of [1, 2, 3]) ids.push(await insertTx({ booked_on: `${m}-03`, amount: -100 * i, counterparty: `GRUPA ${i} ${m}`, dedupe_key: `t9b:${i}:${m}` }))
  await login(page, 'negovan'); await openMonth(page, m)
  for (const i of [1, 2, 3]) await row(page, `GRUPA ${i} ${m}`).getByRole('checkbox').check()
  await page.getByLabel('Prebaci u').selectOption({ label: 'Zajedničko' })
  await page.getByRole('button', { name: 'Primeni' }).click()
  await expect.poll(async () => (await q('select array_agg(distinct location_id) l from transactions where id = any($1)', [ids]))[0].l).toEqual([3])
})

test('podela 50/50 i ukidanje podele', async ({ page }, info) => {
  const m = M(info.project.name)
  const id = await insertTx({ booked_on: `${m}-04`, amount: -6000, counterparty: `PODELA ${m}`, dedupe_key: `t9c:${m}` })
  await login(page, 'negovan'); await openMonth(page, m)
  await row(page, `PODELA ${m}`).getByRole('button', { name: 'Detalji' }).click()
  const detail = page.getByRole('region', { name: 'Detalji transakcije' })
  await detail.getByRole('button', { name: 'Podeli' }).click()
  await detail.getByLabel('Valjevo %').fill('50')
  await detail.getByLabel('Vranje %').fill('50')
  await detail.getByRole('button', { name: 'Sačuvaj podelu' }).click()
  await expect(detail.getByRole('list', { name: 'Podela' })).toContainText('Valjevo')
  await expect(detail.getByRole('list', { name: 'Podela' })).toContainText('Vranje')
  await expect(detail.getByRole('list', { name: 'Podela' })).toContainText('-3.000,00')
  expect((await q('select count(*)::int n from transaction_splits where transaction_id=$1', [id]))[0].n).toBe(2)
  await detail.getByRole('button', { name: 'Ukloni podelu' }).click()
  await expect(detail.getByRole('list', { name: 'Podela' })).toHaveCount(0)
  expect((await q('select count(*)::int n from transaction_splits where transaction_id=$1', [id]))[0].n).toBe(0)
})

test('„uvek ovako“ pravi pravilo i ne dira ručno postavljene', async ({ page }, info) => {
  const m = M(info.project.name)
  const merchant = `MESARA UVEK ${info.project.name.toUpperCase()}`
  const a = await insertTx({ booked_on: `${m}-05`, amount: -700, counterparty: `${merchant} A`, merchant, dedupe_key: `t9d:a:${m}` })
  const b = await insertTx({ booked_on: `${m}-06`, amount: -800, counterparty: `${merchant} B`, merchant, dedupe_key: `t9d:b:${m}` })
  const c = await insertTx({ booked_on: `${m}-07`, amount: -900, counterparty: `${merchant} C`, merchant, location_id: 3, location_source: 'manual', dedupe_key: `t9d:c:${m}` })
  await login(page, 'negovan'); await openMonth(page, m)
  await row(page, `${merchant} A`).getByLabel('Lokacija').selectOption({ label: 'Vranje' })
  const offer = page.getByRole('region', { name: 'Uvek ovako' })
  await expect(offer).toContainText(merchant)
  await offer.getByLabel('Primeni i na postojeće stavke').check()
  await offer.getByRole('button', { name: 'Napravi pravilo' }).click()
  await expect(offer).toHaveCount(0)
  const rules = await q(`select priority, source, location_id from rules where pattern ilike $1`, [`%${merchant.split(' ')[0]}%UVEK%`])
  expect(rules[0]).toEqual({ priority: 2, source: 'user', location_id: 2 })
  const rows = await q('select id, location_id from transactions where id = any($1) order by id', [[a, b, c]])
  expect(rows.map((r) => r.location_id)).toEqual([2, 2, 3])
})

test('razvrstavanje menja kategoriju i skida stavku sa liste za razvrstavanje', async ({ page }, info) => {
  const m = M(info.project.name)
  const unk = await idOf(`select id from categories where name='Za razvrstavanje'`)
  const id = await insertTx({ booked_on: `${m}-08`, amount: -450, counterparty: `NEPOZNAT ${m}`, category_id: unk, dedupe_key: `t9e:${m}` })
  await login(page, 'negovan')
  await page.goto(`/transakcije?mesec=${m}&kategorija=${unk}`)
  await row(page, `NEPOZNAT ${m}`).getByRole('button', { name: 'Detalji' }).click()
  await page.getByRole('region', { name: 'Detalji transakcije' }).getByLabel('Kategorija').selectOption({ label: 'Hrana i domaćinstvo' })
  await expect.poll(async () => (await q('select category_source from transactions where id=$1', [id]))[0].category_source).toBe('manual')
  await page.reload()
  await expect(row(page, `NEPOZNAT ${m}`)).toHaveCount(0)
})

test('filteri po kartici i načinu plaćanja', async ({ page }, info) => {
  const m = M(info.project.name)
  const dina = await idOf(`select id from cards where last4='1682'`)
  const mc = await idOf(`select id from cards where last4='6429'`)
  await insertTx({ booked_on: `${m}-09`, amount: -111, counterparty: `DINA KUPOVINA ${m}`, card_id: dina, dedupe_key: `t9f:1:${m}` })
  await insertTx({ booked_on: `${m}-09`, amount: -222, counterparty: `MC KUPOVINA ${m}`, card_id: mc, dedupe_key: `t9f:2:${m}` })
  await login(page, 'negovan'); await openMonth(page, m)
  await page.getByLabel('Kartica').selectOption({ label: 'Dina …1682' })
  await page.getByLabel('Način').selectOption({ label: 'Kartica' })
  await expect(row(page, `DINA KUPOVINA ${m}`)).toBeVisible()
  await expect(row(page, `MC KUPOVINA ${m}`)).toHaveCount(0)
})

test('član samo čita transakcije', async ({ page }, info) => {
  const m = M(info.project.name)
  await insertTx({ booked_on: `${m}-10`, amount: -333, counterparty: `CITANJE ${m}`, dedupe_key: `t9g:${m}` })
  await login(page, 'jasmina'); await openMonth(page, m)
  const r = row(page, `CITANJE ${m}`)
  await expect(r).toBeVisible()
  await expect(r.getByRole('checkbox')).toHaveCount(0)
  await expect(r.getByRole('combobox')).toHaveCount(0)
  await r.getByRole('button', { name: 'Detalji' }).click()
  await expect(page.getByRole('region', { name: 'Detalji transakcije' }).getByRole('button', { name: 'Podeli' })).toHaveCount(0)
})
