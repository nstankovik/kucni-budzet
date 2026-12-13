import { expect, test } from '@playwright/test'
import { createRequire } from 'node:module'
import { db, idOf, insertTx, login } from './helpers'

const XLSX = createRequire(import.meta.url)('xlsx') as typeof import('xlsx')
test.describe.configure({ mode: 'serial' })
async function q(sql: string, params: unknown[] = []) { const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows }
const URL = '/racuni?prikaz=cek&mesec=2031-03'

test.beforeAll(async () => {
  if ((await q(`select 1 from transactions where description = 'cek-e2e'`)).length) return
  await q(`insert into coverage_months (month) values ('2031-03-01') on conflict do nothing`)
  await insertTx({ booked_on: '2031-03-16', amount: -3538.26, category_id: await idOf(`select id from categories where name='Struja'`), location_id: 1, description: 'cek-e2e', kind: 'nalog' })
})

test('ček lista za Valjevo i Vranje sa stavkama iz tabele', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto(URL)
  const list = page.getByRole('list', { name: 'Stavke ček liste' })
  await expect(list.getByRole('listitem')).toHaveCount(7)
  await expect(list).toContainText('Vidrak (đubrarina)')
  await expect(list).toContainText('Održavanje zgrade')
  await page.getByRole('tab', { name: 'Vranje' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(5)
  await expect(list).toContainText('Komrad')
  await expect(list).toContainText('Telekom internet i televizija')
})

test('uplata sa izvoda se prenosi u ček listu bez dupliranja, a ručni unos se čuva', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'menja bazu; radi se jednom')
  await login(page, 'negovan')
  await page.goto(URL)
  const struja = page.getByRole('listitem', { name: 'Struja' })
  await expect(struja).toContainText('Na izvodu: 3.538,26 RSD')
  await struja.getByRole('button', { name: 'Prenesi u ček listu' }).click()
  await expect(struja).toContainText('Plaćeno')
  expect(await q(`select b.status, b.amount_paid::float paid, t.bill_id = b.id linked from bills b join checklist_items i on i.id = b.checklist_item_id
    join transactions t on t.description = 'cek-e2e' where i.name = 'Struja' and i.location_id = 1 and b.period = '2031-03-01'`))
    .toEqual([{ status: 'placen', paid: 3538.26, linked: true }])
  expect(await q(`select count(*)::int n from v_expense_lines where day between '2031-03-01' and '2031-03-31' and amount_rsd = -3538.26`)).toEqual([{ n: 1 }])

  const voda = page.getByRole('listitem', { name: 'Voda' })
  await voda.getByLabel('Plaćen iznos').fill('1.200,50')
  await voda.getByLabel('Dugovanje').fill('1.200,50')
  await voda.getByLabel('Datum').fill('2031-03-20')
  await voda.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(voda).toContainText('Plaćeno')
  await expect(page.getByRole('status')).toContainText('Plaćeno 2 od 7')
})

test('administrator dodaje i briše red', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile')
  await login(page, 'negovan')
  await page.goto(URL)
  await page.getByRole('tab', { name: 'Vranje' }).click()
  const form = page.getByRole('form', { name: 'Dodaj red' })
  await form.getByLabel('Naziv stavke').fill('Grejanje Vranje')
  await form.getByLabel('Kategorija').selectOption({ label: 'Grejanje' })
  await form.getByRole('button', { name: 'Dodaj red' }).click()
  const list = page.getByRole('list', { name: 'Stavke ček liste' })
  await expect(list.getByRole('listitem')).toHaveCount(6)
  await list.getByRole('button', { name: 'Obriši red Grejanje Vranje' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(5)
})

test('izvoz u Excel daje dva lista u rasporedu tabele', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile')
  await login(page, 'negovan')
  await page.goto(URL)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Izvoz u Excel (2031)' }).click()
  const wb = XLSX.readFile(await (await download).path())
  expect(wb.SheetNames).toEqual(['Računi Valjevo', 'Računi Vranje'])
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets['Računi Valjevo'], { header: 1, defval: null })
  expect(rows[1].slice(0, 5)).toEqual(['Mesec', 'Struja', null, null, 'Vidrak (đubrarina)'])
  expect(rows[2].slice(1, 4)).toEqual(['Plaćen Iznos', 'Dugovanje', 'Datum'])
  expect(rows[5].slice(0, 4)).toEqual(['Mart', 3538.26, 3538.26, '16.3.2031.'])
})

test('članica vidi ček listu bez dodavanja i brisanja redova', async ({ page }) => {
  await login(page, 'jasmina')
  await page.goto(URL)
  await expect(page.getByRole('list', { name: 'Stavke ček liste' }).getByRole('listitem')).toHaveCount(7)
  await expect(page.getByRole('form', { name: 'Dodaj red' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Obriši red/ })).toHaveCount(0)
})

test('račun unet kroz „Nov račun“ sam popunjava svoju stavku u ček listi', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'menja bazu; radi se jednom')
  await login(page, 'negovan')
  await page.goto('/racuni/novi')
  await page.getByLabel('Kategorija').selectOption({ label: 'Grejanje' })
  await page.getByLabel('Lokacija').selectOption({ label: 'Valjevo' })
  await page.getByLabel('Mesec').fill('2031-05')
  await page.getByLabel('Zaduženje').fill('6.210,00')
  await page.getByLabel('Plaćeno', { exact: true }).fill('6.210,00')
  await page.getByLabel('Datum plaćanja').fill('2031-05-12')
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(page).toHaveURL(/\/racuni\?mesec=2031-05/)

  await page.goto('/racuni?prikaz=cek&mesec=2031-05')
  const toplana = page.getByRole('listitem', { name: 'Toplana' })
  await expect(toplana).toContainText('Plaćeno')
  await expect(toplana.getByLabel('Plaćen iznos')).toHaveValue('6.210,00')
  await expect(toplana.getByLabel('Datum')).toHaveValue('2031-05-12')
})
