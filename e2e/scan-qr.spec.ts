import { expect, test } from '@playwright/test'
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { db, idOf, insertTx, login } from './helpers'

const QR = createRequire(import.meta.url)('qrcode') as { toFile: (path: string, text: string, o?: object) => Promise<void> }
test.describe.configure({ mode: 'serial' })
const DIR = new URL('./test-results/', import.meta.url).pathname
const NEW_QR = DIR + 'qr-novi.png', KNOWN_QR = DIR + 'qr-poznat.png', NO_QR = DIR + 'bez-qr.png'
async function q(sql: string, params: unknown[] = []) { const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows }

test.beforeAll(async () => {
  mkdirSync(DIR, { recursive: true })
  await QR.toFile(NEW_QR, 'K:PR|V:01|C:1|R:840000000012345699|N:JKP Probna Voda\r\nTest 1, Valjevo|I:RSD2345,67|SF:189|S:Racun za vodu 05/2030|RO:97556677889900', { width: 600 })
  await QR.toFile(KNOWN_QR, 'K:PR|V:01|C:1|R:840000000099999911|N:Probni Elektro|I:RSD1000,00|SF:189|S:Struja 06/2030|RO:00998877', { width: 600 })
  await QR.toFile(NO_QR, 'https://example.com/nije-nalog', { width: 300 })
  if ((await q(`select 1 from transactions where description like 'qr-e2e%'`)).length) return
  const struja = await idOf(`select id from categories where name='Struja'`)
  await q(`insert into payees (name, account_number, default_category_id, default_location_id) values ('Probni Elektro', '840-0000000999999-11', $1, 2)`, [struja])
  await q(`insert into coverage_months (month) values ('2030-05-01') on conflict do nothing`)
  const hrana = await idOf(`select id from categories where name='Hrana i domaćinstvo'`)
  // Uplata sa izvoda: druga (pogrešna) kategorija, ali nosi poziv na broj sa računa.
  await insertTx({ booked_on: '2030-05-18', amount: -2345.67, category_id: hrana, kind: 'nalog', description: 'qr-e2e Referenca 556677889900', counterparty: 'JKP PROBNA VODA', location_id: 3 })
})

test('skeniran račun popunjava formu, dodaje primaoca i vezuje se za uplatu sa izvoda', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'menja bazu; radi se jednom')
  await login(page, 'negovan')
  await page.goto('/racuni/novi')
  await page.getByLabel('Fotografija QR koda').setInputFiles(NEW_QR)
  await expect(page.getByRole('status')).toContainText('JKP Probna Voda (novi primalac), 2.345,67 RSD')
  await expect(page.getByLabel('Zaduženje')).toHaveValue('2.345,67')
  await expect(page.getByLabel('Mesec')).toHaveValue('2030-05')
  await expect(page.getByLabel('Poziv na broj')).toHaveValue('556677889900')
  await page.getByLabel('Kategorija').selectOption({ label: 'Voda' })
  await page.getByLabel('Lokacija').selectOption({ label: 'Valjevo' })
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(page).toHaveURL(/\/racuni\?mesec=2030-05/)

  expect(await q(`select name, account_number from payees where name='JKP Probna Voda'`)).toEqual([{ name: 'JKP Probna Voda', account_number: '840-0000000123456-99' }])
  expect(await q(`select b.status, t.location_id, t.location_source from bills b join transactions t on t.bill_id=b.id where b.payment_ref='556677889900'`))
    .toEqual([{ status: 'placen', location_id: 1, location_source: 'bill' }])
  // U izveštaju se trošak pojavljuje samo jednom.
  expect(await q(`select count(*)::int n from v_expense_lines where day between '2030-05-01' and '2030-05-31' and amount_rsd = -2345.67`)).toEqual([{ n: 1 }])
})

test('poznat primalac se prepoznaje po broju računa', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile')
  await login(page, 'negovan')
  await page.goto('/racuni/novi')
  await page.getByLabel('Fotografija QR koda').setInputFiles(KNOWN_QR)
  await expect(page.getByRole('status')).toContainText('Probni Elektro, 1.000,00 RSD')
  await expect(page.getByLabel('Primalac')).toHaveValue(String(await idOf(`select id from payees where name='Probni Elektro'`)))
  await expect(page.getByLabel('Kategorija')).toHaveValue(String(await idOf(`select id from categories where name='Struja'`)))
  await expect(page.getByLabel('Lokacija')).toHaveValue('2')
  await expect(page.getByLabel('Mesec')).toHaveValue('2030-06')
})

test('slika bez naloga za plaćanje daje jasnu poruku', async ({ page }) => {
  await login(page, 'jasmina')
  await page.goto('/racuni/novi')
  await page.getByLabel('Fotografija QR koda').setInputFiles(NO_QR)
  await expect(page.getByRole('alert')).toContainText('Pročitan je QR kod, ali to nije nalog za plaćanje')
})
