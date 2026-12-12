import { expect, test } from '@playwright/test'
import { db, login } from './helpers'

async function q(sql: string, params: unknown[] = []) { const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows }

test.beforeAll(async () => {
  if ((await q(`select 1 from bank_accounts where number = '999-0000000001234-56'`)).length) return
  const [rsd] = await q(`insert into bank_accounts (number, currency, label) values ('999-0000000001234-56', 'RSD', 'Probni dinarski') returning id`)
  const [eur] = await q(`insert into bank_accounts (number, currency, label) values ('999000000000777788', 'EUR', 'Probni devizni') returning id`)
  const [s1] = await q(`insert into statements (bank_account_id, number, period_from, period_to, opening, closing) values ($1, 1, '2034-01-01', '2034-01-31', 50000, 44000) returning id`, [rsd.id])
  const [s2] = await q(`insert into statements (bank_account_id, number, period_from, period_to, opening, closing) values ($1, 2, '2034-02-01', '2034-02-28', 44000, 43000) returning id`, [rsd.id])
  const [e1] = await q(`insert into statements (bank_account_id, number, period_from, period_to, opening, closing) values ($1, 1, '2034-01-01', '2034-01-31', 1000, 1250) returning id`, [eur.id])
  const tx = (st: number, day: string, amount: number, rsd: number, cls = 'expense', cur = 'RSD') => q(`insert into transactions (statement_id, booked_on, amount, currency, amount_rsd, kind, location_id, class, source) values ($1, $2, $3, $4, $5, 'nalog', 3, $6, 'izvod')`, [st, day, amount, cur, rsd, cls])
  await tx(s1.id, '2034-01-10', -2500, -2500)
  await tx(s1.id, '2034-01-20', -3500, -3500)
  await tx(s2.id, '2034-02-05', -1000, -1000)
  await tx(e1.id, '2034-01-15', 250, 29300, 'income', 'EUR')
})

const account = (page: import('@playwright/test').Page, name: string) => page.getByRole('region', { name: 'Stanje računa' }).getByRole('group', { name })

test('stanje dinarskog i deviznog računa na izabrani dan', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'isti podaci; dovoljno jednom')
  await login(page, 'negovan')
  await page.goto('/?period=MTD&ref=2034-01-15')
  const day = page.getByRole('region', { name: 'Stanje računa' }).getByLabel('Stanje na dan')
  await day.fill('2034-01-15')
  await expect(account(page, 'Probni dinarski')).toContainText('47.500,00 RSD')
  await expect(account(page, 'Probni dinarski')).toContainText('Prema izvodu br. 1.')
  await expect(account(page, 'Probni devizni')).toContainText('1.250,00 EUR')
  await expect(account(page, 'Probni devizni')).toContainText('≈ 146.500,00 RSD')

  await day.fill('2034-01-25')
  await expect(account(page, 'Probni dinarski')).toContainText('44.000,00 RSD')
  await day.fill('2034-03-10')
  await expect(account(page, 'Probni dinarski')).toContainText('43.000,00 RSD')
  await expect(account(page, 'Probni dinarski')).toContainText('Poslednje poznato stanje, sa izvoda br. 2 od 28.02.2034. Za kasnije')
  await day.fill('2033-12-31')
  await expect(account(page, 'Probni dinarski')).toContainText('Za ovaj dan nema uvezenog izvoda.')
})

test('članica ne vidi stanje računa', async ({ page }) => {
  await login(page, 'jasmina')
  await page.goto('/?period=MTD&ref=2034-01-15')
  await expect(page.getByRole('heading', { name: 'Početna' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Stanje računa' })).toHaveCount(0)
})
