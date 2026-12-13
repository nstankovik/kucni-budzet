import { expect, test } from '@playwright/test'
import { login } from './helpers'

test.describe.configure({ mode: 'serial' })

test('član unosi račun i označava ga kao plaćen', async ({ page }, info) => {
  await login(page, 'jasmina')
  await page.goto('/racuni/novi')
  await page.getByLabel('Primalac').selectOption({ label: 'SBB' })
  await expect(page.getByLabel('Kategorija')).toHaveValue(/\d+/)
  await page.getByLabel('Mesec').fill('2026-12')
  await page.getByLabel('Zaduženje').fill('4.549,00')
  await page.getByLabel('Napomena').fill(`test ${info.project.name}`)
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await page.getByLabel('Mesec').fill('2026-12')
  const row = page.getByRole('listitem').filter({ hasText: `test ${info.project.name}` })
  await expect(row).toContainText('Neplaćen')
  await row.getByRole('button', { name: 'Označi plaćeno' }).click()
  await expect(row).toContainText('Plaćen')
  const n = new Date(); const pad = (x: number) => String(x).padStart(2, '0')
  const today = `${pad(n.getDate())}.${pad(n.getMonth() + 1)}.${n.getFullYear()}.`
  await expect(row).toContainText(today)
})

test('izmena iznosa se vidi u listi i istoriji', async ({ page }, info) => {
  await login(page, 'jasmina')
  await page.goto('/racuni')
  await page.getByLabel('Mesec').fill('2026-12')
  const row = page.getByRole('listitem').filter({ hasText: `test ${info.project.name}` })
  await row.getByRole('button', { name: 'Izmeni' }).click()
  await page.getByLabel('Zaduženje').fill('4.848,00')
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await page.getByLabel('Mesec').fill('2026-12')
  const updated = page.getByRole('listitem').filter({ hasText: `test ${info.project.name}` })
  await expect(updated).toContainText('4.848,00')
  await updated.getByRole('button', { name: 'Istorija' }).click()
  await expect(page.getByRole('region', { name: 'Istorija izmena' })).toContainText('4.549,00 → 4.848,00')
})

test('filter prikazuje samo neplaćene račune izabranog meseca', async ({ page }, info) => {
  await login(page, 'jasmina')
  await page.goto('/racuni/novi')
  await page.getByLabel('Primalac').selectOption({ label: 'JKP Vidrak' })
  await page.getByLabel('Mesec').fill('2026-11')
  await page.getByLabel('Zaduženje').fill('2.878')
  await page.getByLabel('Napomena').fill(`novembar ${info.project.name}`)
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(page).toHaveURL(/\/racuni\?mesec=2026-11/)
  await page.getByLabel('Mesec').fill('2026-12')
  await page.getByLabel('Status').selectOption({ label: 'Neplaćen' })
  await expect(page.getByRole('listitem').filter({ hasText: `test ${info.project.name}` })).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ hasText: `novembar ${info.project.name}` })).toHaveCount(0)
  await page.getByLabel('Mesec').fill('2026-11')
  await expect(page.getByRole('listitem').filter({ hasText: `novembar ${info.project.name}` })).toBeVisible()
})

test('na telefonu nema horizontalnog pomeranja', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile')
  await login(page, 'jasmina')
  for (const path of ['/racuni', '/racuni/novi']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, path).toBeLessThanOrEqual(0)
  }
})
