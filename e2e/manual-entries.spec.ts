import { expect, test } from '@playwright/test'
import { db, idOf, insertTx, login, tokenFor } from './helpers'

test.describe.configure({ mode: 'serial' })
const chequeNo = (p: string) => (p === 'desktop' ? '91000001' : '91000002')

test('administrator unosi nov ček', async ({ page }, info) => {
  await login(page, 'negovan')
  await page.goto('/cekovi/novi')
  await page.getByLabel('Broj čeka').fill(chequeNo(info.project.name))
  await page.getByLabel('Datum').fill('2026-12-10')
  await page.getByLabel('Primalac').fill('Majstor Petrović')
  await page.getByLabel('Iznos').fill('5.000')
  await page.getByLabel('Kategorija').selectOption({ label: 'Kuća, tehnika i nameštaj' })
  await page.getByLabel('Lokacija').selectOption({ label: 'Valjevo' })
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  const row = page.getByRole('listitem').filter({ hasText: chequeNo(info.project.name) })
  await expect(row).toContainText('Majstor Petrović')
  await expect(row).toContainText('Nerealizovan')
})

test('ček sa postojećim brojem se odbija', async ({ page }, info) => {
  await login(page, 'negovan')
  await page.goto('/cekovi/novi')
  await page.getByLabel('Broj čeka').fill(chequeNo(info.project.name))
  await page.getByLabel('Datum').fill('2026-12-11')
  await page.getByLabel('Primalac').fill('Neko drugi')
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(page.getByRole('alert')).toContainText('Ček sa ovim brojem već postoji')
})

test('raspodela gotovine seli trošak, a ukupno ostaje isto', async ({ page }, info) => {
  const month = info.project.name === 'desktop' ? '2026-02' : '2026-04'
  const card = await idOf(`select id from cards where last4 = '6429'`)
  const got = await idOf(`select id from categories where name = 'Gotovina (bankomat)'`)
  await insertTx({ booked_on: `${month}-03`, amount: -20000, card_id: card, category_id: got, location_id: 1, counterparty: 'BANKOMAT TEST', dedupe_key: `t8:${month}` })
  const sum = async () => {
    const c = await db()
    const r = await c.query(`select location_id, sum(amount_rsd)::numeric s from v_expense_lines where to_char(day,'YYYY-MM') = $1 group by location_id`, [month])
    await c.end()
    return Object.fromEntries(r.rows.map((x) => [x.location_id, Number(x.s)]))
  }
  const before = await sum()
  await login(page, 'negovan')
  for (const [loc, amount] of [['Valjevo', '15.000'], ['Vranje', '5.000']]) {
    await page.goto('/gotovina/nova')
    await page.getByLabel('Dan').fill(`${month}-05`)
    await page.getByLabel('Kartica').selectOption({ label: 'Mastercard …6429' })
    await expect(page.getByLabel('Lokacija podizanja')).toHaveValue('1')
    await page.getByLabel('Lokacija potrošnje').selectOption({ label: loc })
    await page.getByLabel('Kategorija').selectOption({ label: 'Hrana i domaćinstvo' })
    await page.getByLabel('Iznos').fill(amount)
    await page.getByRole('button', { name: /Sačuvaj/ }).click()
    await expect(page.getByRole('status')).toContainText('Sačuvano')
  }
  await page.goto('/gotovina/nova')
  await page.getByLabel('Dan').fill(`${month}-05`)
  await page.getByLabel('Kartica').selectOption({ label: 'Mastercard …6429' })
  await expect(page.getByTestId('cash-summary')).toContainText('raspoređeno 20.000,00 od 20.000,00')
  const after = await sum()
  expect((after[1] ?? 0) + (after[2] ?? 0)).toBe((before[1] ?? 0) + (before[2] ?? 0))
  expect(after[2] - (before[2] ?? 0)).toBe(-5000)
  expect(after[1] - before[1]).toBe(5000)
})

test('raspodela veća od podignutog traži potvrdu', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto('/gotovina/nova')
  await page.getByLabel('Dan').fill('2026-02-06')
  await page.getByLabel('Kartica').selectOption({ label: 'Mastercard …6429' })
  await page.getByLabel('Kategorija').selectOption({ label: 'Hrana i domaćinstvo' })
  await page.getByLabel('Iznos').fill('25.000')
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(page.getByRole('alert')).toContainText('Raspoređeno više nego što je podignuto')
  await expect(page.getByRole('button', { name: 'Ipak sačuvaj' })).toBeVisible()
})

test('kartični trošak unet unapred je rashod', async ({ page }, info) => {
  await login(page, 'negovan')
  await page.goto('/transakcije/nova')
  await page.getByLabel('Datum').fill('2026-12-09')
  await page.getByLabel('Kartica').selectOption({ label: 'Dina …1682' })
  await page.getByLabel('Iznos').fill('2.500')
  await page.getByLabel('Kategorija').selectOption({ label: 'Hrana i domaćinstvo' })
  await page.getByLabel('Opis').fill(`unapred ${info.project.name}`)
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(page.getByRole('status')).toContainText('Sačuvano')
  const c = await db()
  const r = await c.query(`select kind, class, source, amount_rsd::numeric a from transactions where description = $1`, [`unapred ${info.project.name}`])
  await c.end()
  expect(r.rows[0]).toEqual({ kind: 'kartica', class: 'expense', source: 'rucno', a: '-2500.00' })
})

test('administrator unosi ručni prihod', async ({ page }, info) => {
  await login(page, 'negovan')
  await page.goto('/prihod/novi')
  await page.getByLabel('Datum').fill('2026-12-08')
  await page.getByLabel('Iznos').fill('20.000')
  await page.getByLabel('Opis').fill(`prihod ${info.project.name}`)
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(page.getByRole('status')).toContainText('Sačuvano')
  const c = await db()
  const r = await c.query(`select class, amount_rsd::numeric a from transactions where description = $1`, [`prihod ${info.project.name}`])
  await c.end()
  expect(r.rows[0]).toEqual({ class: 'income', a: '20000.00' })
})

test('član nema opciju prihoda i baza mu odbija upis', async ({ page }, info) => {
  await login(page, 'jasmina')
  if (info.project.name === 'mobile') await page.getByRole('navigation', { name: 'Donja navigacija' }).getByRole('button', { name: 'Dodaj' }).click()
  else await page.getByRole('navigation', { name: 'Glavni meni' }).getByRole('button', { name: 'Dodaj' }).click()
  await expect(page.getByRole('menuitem', { name: 'Prihod' })).toHaveCount(0)
  const token = await tokenFor('jasmina')
  const r = await fetch('http://localhost:54321/rest/v1/transactions', {
    method: 'POST',
    headers: { apikey: process.env.ANON_KEY ?? '', authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ booked_on: '2026-12-01', amount: 1, amount_rsd: 1, kind: 'rucno', location_id: 1, class: 'income', source: 'rucno' }),
  })
  expect(r.status).toBeGreaterThanOrEqual(400)
})
