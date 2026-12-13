import { expect, test } from '@playwright/test'
import { db, idOf, insertTx, login } from './helpers'

async function q(sql: string, params: unknown[] = []) { const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows }

test.beforeAll(async () => {
  if ((await q(`select 1 from transactions where description = 'mes-e2e'`)).length) return
  const hrana = await idOf(`select id from categories where name='Hrana i domaćinstvo'`)
  const plata = await idOf(`select id from categories where name='Plata'`)
  for (const [day, amount] of [['2033-01-10', -1000], ['2032-01-15', -800], ['2032-12-05', -500], ['2033-02-03', -1200], ['2033-03-05', -300], ['2032-03-07', -200]] as const)
    await insertTx({ booked_on: day, amount, category_id: hrana, description: 'mes-e2e' })
  await insertTx({ booked_on: '2033-01-31', amount: 5000, category_id: plata, description: 'mes-e2e', class: 'income', kind: 'nalog' })
})

const row = (page: import('@playwright/test').Page, name: string) => page.getByRole('table', { name: 'Mesečna analiza' }).getByRole('row').filter({ hasText: name })

test('mesečna analiza poredi svaki mesec sa SPLY', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto('/?period=MTD&ref=2033-03-31')
  await expect(row(page, 'Januar')).toContainText('1.000,00')
  await expect(row(page, 'Januar')).toContainText('800,00')   // PY
  await expect(row(page, 'Januar')).toContainText('25 %')     // +25 % prema PY
  await expect(row(page, 'Januar')).toContainText('4.000,00') // rezultat = 5.000 − 1.000
  await expect(row(page, 'Februar')).toContainText('1.200,00')
  await expect(row(page, 'Mart')).toContainText('300,00')
  await expect(row(page, 'April')).toContainText('—')
})

test('izveštaj i mesečna analiza porede sa SPLY, bez prethodnog meseca', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto('/?period=MTD&ref=2033-02-28')
  const table = page.getByRole('table', { name: 'Izveštaj' })
  await expect(table.getByRole('columnheader', { name: 'MTD SPLY' })).toBeVisible()
  await expect(table.getByRole('columnheader', { name: 'PM', exact: true })).toHaveCount(0)
  await expect(page.getByRole('table', { name: 'Mesečna analiza' }).getByRole('columnheader', { name: 'SPLY', exact: true })).toBeVisible()
  await expect(table.getByRole('row').filter({ hasText: 'Ukupno rashodi' })).toContainText('1.000,00')
  await expect(page.getByRole('group', { name: 'Rashodi' })).toContainText('MTD SPLY 0')
  await expect(page.getByRole('group', { name: 'Rezultat' })).toContainText('MTD SPLY 0')
})

test('članica vidi mesečnu analizu bez prihoda i rezultata', async ({ page }) => {
  await login(page, 'jasmina')
  await page.goto('/?period=MTD&ref=2033-03-31')
  await expect(row(page, 'Januar')).toContainText('1.000,00')
  await expect(page.getByRole('table', { name: 'Mesečna analiza' }).getByRole('columnheader', { name: 'Prihodi' })).toHaveCount(0)
})
