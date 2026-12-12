import { expect, test } from '@playwright/test'
import { db, login } from './helpers'

const FX = (f: string) => new URL(`./fixtures/${f}`, import.meta.url).pathname
async function q(sql: string, params: unknown[] = []) { const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows }

test('više izvoda odjednom: ispravni se uvoze bez dupliranja, pogrešan zbir se odbija', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'menja bazu; radi se jednom')
  await login(page, 'negovan')
  await page.goto('/uvoz')
  await page.getByLabel('PDF izvod').setInputFiles([FX('izvod-pogresan-zbir.pdf'), FX('izvod-sinteticki-reprint.pdf'), FX('izvod-sinteticki.pdf')])
  const table = page.getByRole('table', { name: 'Izvodi za uvoz' })
  await expect(table.getByRole('row')).toHaveCount(4)
  await expect(table).toContainText('01.01.2027. – 31.01.2027.')
  await page.getByRole('button', { name: /^Uvezi sve \(3\)/ }).click()
  await expect(page.getByRole('region', { name: 'Više izvoda' }).getByRole('status')).toContainText('sa greškom 1', { timeout: 30_000 })
  await expect(table).toContainText('Zbir se ne slaže')
  // Isti izvod iz dva fajla ne pravi duple stavke.
  const [{ n, d }] = await q(`select count(*)::int n, count(distinct dedupe_key)::int d from transactions where source='izvod' and booked_on between '2027-01-01' and '2027-01-31'`)
  expect(n).toBe(d)
  expect(await q(`select count(*)::int n from statements where period_from='2027-01-01'`)).toEqual([{ n: 1 }])
})
