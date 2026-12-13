import { expect, test } from '@playwright/test'
import { db, idOf, insertTx, login } from './helpers'

async function q(sql: string, params: unknown[] = []) { const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows }

test.beforeAll(async () => {
  if ((await q(`select 1 from transactions where description = 'kartice-e2e'`)).length) return
  const card = await idOf(`select id from cards where last4 = '6429'`)
  const hrana = await idOf(`select id from categories where name='Hrana i domaćinstvo'`)
  await insertTx({ booked_on: '2035-03-10', amount: -1500, card_id: card, category_id: hrana, description: 'kartice-e2e' })
})

test('kartica bez potrošnje u izabranom periodu se ne prikazuje u filteru ni u pregledu po kartici', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto('/?period=YTD&ref=2035-12-31')
  const filter = page.getByLabel('Kartica', { exact: true })
  await expect(filter.locator('option')).toHaveText(['Sve', /6429/])
  const byCard = page.getByRole('region', { name: 'Po kartici' })
  await expect(byCard).toContainText('6429')
  await expect(byCard).not.toContainText('1682')

  await page.goto('/?period=YTD&ref=2036-12-31')
  await expect(filter.locator('option')).toHaveText(['Sve'])

  // Isto važi za mesec: u martu 2035. ima potrošnje, u aprilu nema.
  await page.goto('/?period=MTD&ref=2035-03-31')
  await expect(filter.locator('option')).toHaveText(['Sve', /6429/])
  await page.goto('/?period=MTD&ref=2035-04-30')
  await expect(filter.locator('option')).toHaveText(['Sve'])
  await expect(byCard).not.toContainText('6429')
})
