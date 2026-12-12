import { expect, test, type Page } from '@playwright/test'
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { db, idOf, insertTx, login } from './helpers'

const XLSX = createRequire(import.meta.url)('xlsx') as typeof import('xlsx')
test.describe.configure({ mode: 'serial' })
const FILE = new URL('./test-results/racuni-sinteticki.xlsx', import.meta.url).pathname
async function q(sql: string, params: unknown[] = []) { const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows }

test.beforeAll(async () => {
  mkdirSync(new URL('./test-results/', import.meta.url).pathname, { recursive: true })
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    [2029],
    ['Mesec', 'Struja', null, null, 'Voda', null, null, 'Suma', 'Dodatni troškovi', 'Iznos', 'Datum'],
    [null, 'Plaćen Iznos', 'Dugovanje', 'Datum', 'Plaćen Iznos', 'Dugovanje', 'Datum', null, 'Ogrev-drva', '400Eur', 'Mart'],
    ['Mart', 3538, 'NA', '14.3.29.', 1200, null, '20.3.29.'],
    ['April', 4100, null, '14.4.29.', '964+565', null, null],
  ]), 'Računi Valjevo')
  XLSX.writeFile(wb, FILE)
  if ((await q(`select 1 from transactions where description='excel-e2e'`)).length) return
  await q(`insert into coverage_months (month) values ('2029-03-01') on conflict do nothing`)
  const struja = await idOf(`select id from categories where name='Struja'`)
  await insertTx({ booked_on: '2029-03-16', amount: -3538.26, category_id: struja, description: 'excel-e2e', location_id: 3 })
})

async function upload(page: Page) {
  await page.goto('/uvoz/excel')
  await page.getByLabel('Excel fajl').setInputFiles(FILE)
}

test('pregled prikazuje zbirove po godini, stavke za proveru i traži kurs za evre', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'tok uvoza menja bazu; radi se jednom')
  await login(page, 'negovan')
  await page.goto('/uvoz')
  await page.getByRole('link', { name: 'Uvoz iz Excel-a (Računi.xlsx)' }).click()
  await page.getByLabel('Excel fajl').setInputFiles(FILE)
  const year = page.getByRole('region', { name: 'Pregled po godini' }).getByRole('row').filter({ hasText: '2029' })
  await expect(year).toContainText('Valjevo')
  await expect(year).toContainText('4')
  await expect(year).toContainText('10.367,00')
  await expect(page.getByRole('region', { name: 'Za proveru' })).toContainText('zbir iz ćelije')
  await expect(page.getByRole('button', { name: 'Potvrdi uvoz' })).toBeDisabled()
  await expect(page.getByText('Nedostaje kurs za 1 račun u evrima.')).toBeVisible()
})

test('upis računa, povezivanje sa uplatom i ponovni uvoz bez dupliranja', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile')
  await login(page, 'negovan')
  await upload(page)
  await page.getByLabel(/^Kurs za Ogrev-drva/).fill('117,2')
  await page.getByRole('button', { name: 'Potvrdi uvoz' }).click()
  await expect(page.getByRole('status')).toContainText('Uvezeno: 5 računa, 1 povezano sa uplatama sa izvoda, 0 već postoji')

  expect(await q(`select b.status, t.location_id, t.location_source from bills b join transactions t on t.bill_id=b.id where t.description='excel-e2e'`))
    .toEqual([{ status: 'placen', location_id: 1, location_source: 'bill' }])
  expect(await q(`select currency, fx_rate::float as fx, amount_paid::float as paid from bills where source='excel' and note like 'Excel · Ogrev-drva%' and period='2029-03-01'`))
    .toEqual([{ currency: 'EUR', fx: 117.2, paid: 400 }])

  await page.goto('/racuni/uskladjivanje')
  await expect(page.getByRole('list', { name: 'Za usklađivanje' })).toContainText('Excel · Voda')

  await upload(page)
  await page.getByLabel(/^Kurs za Ogrev-drva/).fill('117,2')
  await page.getByRole('button', { name: 'Potvrdi uvoz' }).click()
  await expect(page.getByRole('status')).toContainText('Uvezeno: 0 računa, 0 povezano sa uplatama sa izvoda, 5 već postoji')
  expect(await q(`select count(*)::int as n from bills where source='excel' and period between '2029-01-01' and '2029-12-01'`)).toEqual([{ n: 5 }])
})

test('članica ne vidi uvoz iz Excel-a', async ({ page }) => {
  await login(page, 'jasmina')
  await page.goto('/uvoz/excel')
  await expect(page.getByLabel('Excel fajl')).toHaveCount(0)
})
