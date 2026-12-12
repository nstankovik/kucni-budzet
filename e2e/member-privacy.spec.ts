import { expect, test } from '@playwright/test'
import { login, tokenFor } from './helpers'

test('član ne vidi prihode, rezultat ni stopu štednje', async ({ page }) => {
  await login(page, 'jasmina')
  await page.goto('/?period=MTD&ref=2027-03-31')
  await expect(page.getByRole('group', { name: 'Rashodi' })).toBeVisible()
  for (const name of ['Prihodi', 'Rezultat', 'Stopa štednje']) await expect(page.getByRole('group', { name })).toHaveCount(0)
  const token = await tokenFor('jasmina')
  const r = await fetch('http://localhost:54321/rest/v1/v_income_lines?select=*', { headers: { apikey: process.env.ANON_KEY ?? '', authorization: `Bearer ${token}` } })
  expect(await r.json()).toEqual([])
})
