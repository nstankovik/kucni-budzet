import { expect, test, type Page } from '@playwright/test'
import { db, idOf, login } from './helpers'

test.describe.configure({ mode: 'serial' })
const FX = (f: string) => new URL(`./fixtures/${f}`, import.meta.url).pathname
async function q(sql: string, params: unknown[] = []) { const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows }
async function upload(page: Page, file: string) {
  await page.goto('/uvoz')
  await page.getByLabel('PDF izvod').setInputFiles(FX(file))
}
const row = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text })

test.beforeAll(async () => {
  if ((await q(`select 1 from cheques where number='77770001'`)).length) return
  const kuca = await idOf(`select id from categories where name='Kuća, tehnika i nameštaj'`)
  const hrana = await idOf(`select id from categories where name='Hrana i domaćinstvo'`)
  const struja = await idOf(`select id from categories where name='Struja'`)
  const voda = await idOf(`select id from categories where name='Voda'`)
  const eps = await idOf(`select id from payees where name='EPS AD Beograd'`)
  const dina = await idOf(`select id from cards where last4='1682'`)
  await q(`insert into cheques (number, issued_on, recipient, amount, category_id, location_id) values ('77770001', '2026-12-28', 'Majstor', 5000, $1, 1)`, [kuca])
  await q(`insert into transactions (booked_on, amount, amount_rsd, kind, card_id, description, category_id, category_source, location_id, location_source, class, source)
           values ('2027-01-02', -2500, -2500, 'kartica', $1, 'unapred', $2, 'manual', 2, 'manual', 'expense', 'rucno')`, [dina, hrana])
  // Ručno unet trošak sa malo drugačijim iznosom (napojnica): izvod ga ne potvrđuje automatski.
  await q(`insert into transactions (booked_on, amount, amount_rsd, kind, card_id, description, category_id, category_source, location_id, location_source, class, source)
           values ('2027-01-03', -2530, -2530, 'kartica', $1, 'rucno-slicno', $2, 'manual', 2, 'manual', 'expense', 'rucno')`, [dina, hrana])
  await q(`insert into bills (payee_id, category_id, location_id, period, amount_due, status, source) values ($1, $2, 1, '2027-01-01', 3538, 'neplacen', 'rucno')`, [eps, struja])
  await q(`insert into bills (category_id, location_id, period, amount_due, amount_paid, paid_on, status, source, note) values ($1, 1, '2027-01-01', 999, 999, '2027-01-10', 'placen', 'rucno', 'bez uplate')`, [voda])
})

test('pregled uvoza prikazuje zaglavlje, proveru zbira i spajanja', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'tok uvoza menja bazu; radi se jednom')
  await login(page, 'negovan')
  await upload(page, 'izvod-sinteticki.pdf')
  const head = page.getByRole('region', { name: 'Izvod' })
  await expect(head).toContainText('Izvod br. 1')
  await expect(head).toContainText('01.01.2027. – 31.01.2027.')
  await expect(head).toContainText('50.000,00')
  await expect(head).toContainText('136.961,74')
  await expect(head).toContainText('Zbir ✓')
  for (const f of ['Novo', 'Spojeno', 'Za razvrstavanje', 'Proveri lokaciju', 'Već postoji']) await expect(page.getByRole('button', { name: new RegExp(`^${f}`) })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Spojeno \(3\)/ })).toBeVisible()
  await expect(page.getByRole('row')).toHaveCount(7)
})

test('izmene pre potvrde i upis bez dupliranja', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile')
  await login(page, 'negovan')
  await upload(page, 'izvod-sinteticki.pdf')
  await row(page, 'LIDL 999 VRANJE').getByLabel('Lokacija').selectOption({ label: 'Zajedničko' })
  await row(page, 'NEPOZNATI DUCAN').getByRole('checkbox').uncheck()
  await page.getByRole('button', { name: 'Potvrdi uvoz' }).click()
  await expect(page.getByRole('status')).toContainText('Uvezeno')
  // Ručni unos koji izvod nije potvrdio: ponuđen kao mogući duplikat i uklonjen.
  const unconfirmed = page.getByRole('region', { name: 'Nepotvrđeni ručni troškovi' })
  await expect(unconfirmed).toContainText('rucno-slicno')
  await expect(unconfirmed).toContainText('Možda je ovo na izvodu')
  await unconfirmed.getByRole('button', { name: 'Ukloni ručni unos' }).click()
  await expect(unconfirmed).toHaveCount(0)
  expect(await q(`select deleted_at is not null as obrisano from transactions where description = 'rucno-slicno'`)).toEqual([{ obrisano: true }])

  const lidl = await q(`select location_id, location_source from transactions where counterparty like 'LIDL 999%'`)
  expect(lidl).toEqual([{ location_id: 3, location_source: 'manual' }])
  expect(await q(`select id from transactions where counterparty like 'NEPOZNATI DUCAN%'`)).toHaveLength(0)
  const cheque = await q(`select t.location_id, c.name, t.cheque_id is not null as linked from transactions t join categories c on c.id=t.category_id where t.kind='cek' and t.booked_on='2027-01-05'`)
  expect(cheque).toEqual([{ location_id: 1, name: 'Kuća, tehnika i nameštaj', linked: true }])
  const card = await q(`select source, description, dedupe_key is not null as k from transactions where amount_rsd = -2500 and booked_on between '2027-01-01' and '2027-01-31'`)
  expect(card).toEqual([{ source: 'izvod', description: 'unapred', k: true }])
  const bill = await q(`select b.status, t.location_id from bills b join transactions t on t.bill_id=b.id where b.amount_due=3538 and b.period='2027-01-01'`)
  expect(bill).toEqual([{ status: 'placen', location_id: 1 }])
  const st = await q(`select jsonb_array_length(outstanding_cheques) n from statements where period_from='2027-01-01'`)
  expect(st).toEqual([{ n: 2 }])
  expect(await q(`select month from coverage_months where month='2027-01-01'`)).toHaveLength(1)
})

test('isti fajl se ne uvozi dvaput', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile')
  await login(page, 'negovan')
  await upload(page, 'izvod-sinteticki.pdf')
  await expect(page.getByRole('alert')).toContainText('Već uvezen')
})

test('ponovna štampa koristi postojeći izvod i čuva ručne izmene', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile')
  await login(page, 'negovan')
  await upload(page, 'izvod-sinteticki-reprint.pdf')
  await expect(page.getByRole('button', { name: /^Već postoji \(5\)/ })).toBeVisible()
  await row(page, 'NEPOZNATI DUCAN').getByRole('checkbox').uncheck()
  await page.getByRole('button', { name: 'Potvrdi uvoz' }).click()
  await expect(page.getByRole('status')).toContainText('Uvezeno')
  expect(await q(`select id from statements where period_from='2027-01-01'`)).toHaveLength(1)
  expect(await q(`select location_id from transactions where counterparty like 'LIDL 999%'`)).toEqual([{ location_id: 3 }])
})

test('izvod sa pogrešnim zbirom se ne može potvrditi', async ({ page }) => {
  await login(page, 'negovan')
  await upload(page, 'izvod-pogresan-zbir.pdf')
  await expect(page.getByRole('alert')).toContainText('Zbir se ne slaže')
  await expect(page.getByRole('button', { name: 'Potvrdi uvoz' })).toHaveCount(0)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test('plaćen račun bez uplate je na listi za usklađivanje', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto('/racuni/uskladjivanje')
  await expect(page.getByRole('listitem').filter({ hasText: 'bez uplate' })).toBeVisible()
})

test('član nema pristup uvozu', async ({ page }) => {
  await login(page, 'jasmina')
  await page.goto('/uvoz')
  await expect(page.getByRole('alert')).toContainText('Nemate pristup')
})

test('ručni trošak za mesec čiji je izvod uvezen traži potvrdu', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile')
  await login(page, 'negovan')
  await page.goto('/transakcije/nova')
  await page.getByLabel('Datum').fill('2027-01-02')
  await page.getByLabel('Kartica').selectOption({ label: 'Dina …1682' })
  await page.getByLabel('Iznos').fill('2.500,00')
  await page.getByLabel('Kategorija').selectOption({ label: 'Hrana i domaćinstvo' })
  await page.getByLabel('Lokacija').selectOption({ label: 'Vranje' })
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  const warn = page.getByRole('alert', { name: 'Mogući duplikat' })
  await expect(warn).toContainText('Isti trošak već postoji na izvodu')
  await warn.getByRole('button', { name: 'Odustani' }).click()
  await page.getByLabel('Iznos').fill('777,00')
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(warn).toContainText('Izvod za ovaj mesec je već uvezen')
  await warn.getByRole('button', { name: 'Ipak sačuvaj' }).click()
  await expect(page.getByRole('status')).toHaveText('Sačuvano')
})
