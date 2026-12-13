import { expect, test, type Page } from '@playwright/test'
import { createRequire } from 'node:module'
const XLSX = createRequire(import.meta.url)('xlsx') as typeof import('xlsx')
import { db, idOf, insertTx, login } from './helpers'

test.describe.configure({ mode: 'serial' })
async function q(sql: string, params: unknown[] = []) { const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows }
const fmt = (n: number) => { const neg = n < 0; const a = Math.abs(Math.round(n * 100)); const i = Math.floor(a / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return `${neg ? '-' : ''}${i},${String(a % 100).padStart(2, '0')}` }
async function expenseSum(where = '', params: unknown[] = []) {
  const r = await q(`select coalesce(-sum(amount_rsd),0)::numeric s from v_expense_lines where day between '2027-03-01' and '2027-03-31' ${where}`, params)
  return Number(r[0].s)
}
const kpi = (page: Page, name: string) => page.getByRole('group', { name })
const URL_MAR = '/?period=MTD&ref=2027-03-31'

test.beforeAll(async () => {
  if ((await q(`select 1 from transactions where dedupe_key = 'dash:1'`)).length) return
  const c = (n: string) => idOf(`select id from categories where name = $1`, [n])
  const dina = await idOf(`select id from cards where last4='1682'`); const mc = await idOf(`select id from cards where last4='6429'`)
  await insertTx({ booked_on: '2027-03-03', amount: -12000, category_id: await c('Hrana i domaćinstvo'), location_id: 2, card_id: dina, merchant: 'Lidl', counterparty: 'LIDL D1', dedupe_key: 'dash:1' })
  await insertTx({ booked_on: '2027-03-04', amount: -8000, category_id: await c('Hrana i domaćinstvo'), location_id: 1, card_id: mc, merchant: 'Maxi', counterparty: 'MAXI D2', dedupe_key: 'dash:2' })
  await insertTx({ booked_on: '2027-03-05', amount: -10194, kind: 'nalog', category_id: await c('Grejanje'), location_id: 1, counterparty: 'JKP TOPLANA D3', dedupe_key: 'dash:3' })
  await insertTx({ booked_on: '2027-03-06', amount: -790, kind: 'naknada', category_id: await c('Bankarske naknade'), location_id: 3, counterparty: 'Naknada D4', dedupe_key: 'dash:4' })
  await insertTx({ booked_on: '2027-03-07', amount: -399, category_id: await c('Pretplate i aplikacije'), location_id: 3, card_id: mc, merchant: 'Apple', counterparty: 'APPLE D5', dedupe_key: 'dash:5' })
  await insertTx({ booked_on: '2027-03-08', amount: 11620.18, kind: 'konverzija', class: 'internal', category_id: await c('Interni prenos'), location_id: 3, fx_cost_rsd: 139.95, counterparty: 'otkup D6', dedupe_key: 'dash:6' })
  await insertTx({ booked_on: '2027-03-10', amount: 300000, kind: 'nalog', class: 'income', category_id: await c('Plata'), location_id: 3, counterparty: 'PLATA D7', dedupe_key: 'dash:7' })
  const acc = (await q(`insert into bank_accounts (number, currency, label) values ('DASH-RSD', 'RSD', 'test') returning id`))[0].id
  await q(`insert into statements (bank_account_id, number, period_from, period_to, opening, closing, outstanding_cheques) values ($1, 3, '2027-03-01', '2027-03-31', 0, 0, '[{"issuedOn":"2027-02-01","number":"55550001"},{"issuedOn":"2027-02-01","number":"55550002"}]')`, [acc])
  for (const m of ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-09', '2026-10', '2026-11'])
    await q(`insert into coverage_months (month) values ($1) on conflict do nothing`, [`${m}-01`])
})

test('rashodi na dashboardu su jednaki zbiru iz baze', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto(URL_MAR)
  await expect(kpi(page, 'Rashodi')).toContainText(fmt(await expenseSum()))
  await expect(kpi(page, 'Prihodi')).toContainText('300.000,00')
})

test('filteri menjaju brojeve i čuvaju se u adresi', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto(URL_MAR)
  await page.getByLabel('Lokacija', { exact: true }).selectOption({ label: 'Vranje' })
  await page.getByLabel('Kartica', { exact: true }).selectOption({ label: 'Dina …1682' })
  const dina = await idOf(`select id from cards where last4='1682'`)
  await expect(kpi(page, 'Rashodi')).toContainText(fmt(await expenseSum('and location_id = 2 and card_id = $1', [dina])))
  expect(page.url()).toContain('lokacija=2')
  expect(page.url()).toContain(`kartica=${dina}`)
})

test('jedan klik na zbir kategorije prikazuje stavke iznad izveštaja, bez izmena', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto(URL_MAR)
  const hrana = await expenseSum(`and category_id = (select id from categories where name='Hrana i domaćinstvo')`)
  await page.getByRole('button', { name: `Hrana i domaćinstvo MTD: ${fmt(hrana)}` }).click()
  const panel = page.getByRole('region', { name: 'Pregled stavki' })
  await expect(panel).toContainText(`ukupno ${fmt(hrana)} RSD`)
  await expect(panel.getByRole('table', { name: 'Stavke iznosa' }).locator('tbody tr')).toHaveCount(2)
  await expect(panel.getByRole('combobox')).toHaveCount(0)
  await expect(panel.getByRole('checkbox')).toHaveCount(0)
  await expect(page).toHaveURL(/\/\?/)
  await panel.getByRole('button', { name: 'Zatvori pregled' }).click()
  await expect(panel).toHaveCount(0)
})

test('dupli klik na zbir kategorije vodi na njene transakcije za isti period, sa istim zbirom', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto(URL_MAR)
  const hrana = await expenseSum(`and category_id = (select id from categories where name='Hrana i domaćinstvo')`)
  await page.getByRole('button', { name: `Hrana i domaćinstvo MTD: ${fmt(hrana)}` }).dblclick()
  await expect(page).toHaveURL(/\/transakcije\?od=\d{4}-\d{2}-01&do=.*kategorija=\d+/)
  await expect(page.getByRole('region', { name: 'Iz izveštaja' })).toContainText('Hrana i domaćinstvo')
  await expect(page.getByText(`rashodi ${fmt(hrana)} RSD`)).toBeVisible()
  await page.getByRole('button', { name: 'Prikaži ceo mesec' }).click()
  await expect(page.getByRole('region', { name: 'Iz izveštaja' })).toHaveCount(0)
})

test('zbir grupe: klik daje pregled svih kategorija grupe, link vodi na Transakcije', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto(URL_MAR)
  await page.getByRole('button', { name: /^Varijabilni OPEX MTD: / }).click()
  const panel = page.getByRole('region', { name: 'Pregled stavki' })
  await expect(panel).toContainText('Varijabilni OPEX')
  await panel.getByRole('link', { name: 'Otvori u Transakcijama' }).click()
  await expect(page).toHaveURL(/grupa=opex_varijabilni/)
})

test('prebacivanje troška se odmah vidi po lokaciji', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto(`${URL_MAR}&lokacija=2`)
  const before = await expenseSum('and location_id = 2')
  await expect(kpi(page, 'Rashodi')).toContainText(fmt(before))
  await q(`update transactions set location_id = 2, location_source = 'manual' where dedupe_key = 'dash:2'`)
  await page.reload()
  await expect(kpi(page, 'Rashodi')).toContainText(fmt(before + 8000))
  await q(`update transactions set location_id = 1 where dedupe_key = 'dash:2'`)
})

test('stanje podataka prikazuje mesec bez izvoda i nerealizovane čekove', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto('/?period=YTD&ref=2026-11-30')
  const status = page.getByRole('region', { name: 'Stanje podataka' })
  await expect(status).toContainText('nedostaje izvod 8/2026')
  await expect(status).not.toContainText('7/2026')
  await page.goto(URL_MAR)
  await expect(page.getByRole('region', { name: 'Stanje podataka' })).toContainText('Nerealizovani čekovi: 2')
})

test('skriveni troškovi prikazuju naknade, konverziju i pretplate', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto(URL_MAR)
  const hidden = page.getByRole('region', { name: 'Skriveni troškovi' })
  await expect(hidden).toContainText('790,00')
  await expect(hidden).toContainText('139,95')
  await expect(hidden).toContainText('399,00')
})

test('izvoz u Excel daje iste redove kao tabela', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto(URL_MAR)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Izvoz u Excel' }).click()])
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/)
  const wb = XLSX.readFile(await download.path())
  const rows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]], { header: 1 })
  expect(rows[0]).toEqual(['Stavka', 'MTD', 'MTD SPLY', 'Δ', 'Δ %', 'YTD', 'YTD SPLY', 'Δ', 'Δ %'])
  expect(rows.map((r) => r[0])).toContain('Hrana i domaćinstvo')
})

test('na telefonu se tabela prebacuje između MTD i YTD bez pomeranja stranice', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile')
  await login(page, 'negovan')
  await page.goto(URL_MAR)
  const table = page.getByRole('table', { name: 'Izveštaj' })
  await expect(table.getByRole('columnheader', { name: 'MTD', exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'YTD' }).click()
  await expect(table.getByRole('columnheader', { name: 'YTD', exact: true })).toBeVisible()
  await expect(table.getByRole('columnheader', { name: 'MTD', exact: true })).toBeHidden()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test('dashboard sa godinu dana podataka osvežava filtere za manje od 2 s', async ({ page }) => {
  const cat = await idOf(`select id from categories where name='Hrana i domaćinstvo'`)
  if (!(await q(`select 1 from transactions where dedupe_key = 'perf:1'`)).length) {
    await q(`insert into transactions (booked_on, amount, amount_rsd, kind, location_id, class, source, category_id, dedupe_key)
             select date '2028-01-01' + (i % 360), -1000 - i, -1000 - i, 'kartica', 1 + (i % 3), 'expense', 'izvod', $1, 'perf:' || i
             from generate_series(1, 1000) as i`, [cat])
  }
  await login(page, 'negovan')
  await page.goto('/?period=YTD&ref=2028-12-31')
  await expect(kpi(page, 'Rashodi')).toBeVisible()
  const start = Date.now()
  await page.getByLabel('Lokacija', { exact: true }).selectOption({ label: 'Vranje' })
  const vranje = Number((await q(`select -sum(amount_rsd)::numeric s from v_expense_lines where location_id = 2 and day between '2028-01-01' and '2028-12-31'`))[0].s)
  await expect(kpi(page, 'Rashodi')).toContainText(fmt(vranje))
  expect(Date.now() - start).toBeLessThan(2000)
})

test('izvoz liste transakcija u Excel daje iste stavke kao lista', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto('/transakcije?mesec=2027-03')
  const header = page.getByText(/\d+ stavki · rashodi/)
  await expect(header).toBeVisible()
  const count = Number((await header.textContent())!.match(/(\d+) stavki/)![1])
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Izvoz u Excel' }).click()
  const file = await (await download).path()
  const XLSX = createRequire(import.meta.url)('xlsx') as typeof import('xlsx')
  const rows = XLSX.utils.sheet_to_json<unknown[]>(XLSX.readFile(file).Sheets['Transakcije'], { header: 1 })
  expect(rows[0]).toEqual(['Datum', 'Naziv', 'Primalac / prodavac (sa izvoda)', 'Opis', 'Kategorija', 'Lokacija', 'Kartica', 'Način', 'Vrsta', 'Iznos (RSD)', 'Iznos u valuti', 'Valuta'])
  expect(rows).toHaveLength(count + 1)
})
