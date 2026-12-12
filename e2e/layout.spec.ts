import { expect, test } from '@playwright/test'
import { login } from './helpers'

const MAIN = ['Početna', 'Transakcije', 'Računi', 'Dodaj', 'Više']

test('raspored prati veličinu ekrana', async ({ page }, info) => {
  await login(page, 'jasmina')
  const bottom = page.getByRole('navigation', { name: 'Donja navigacija' })
  const side = page.getByRole('navigation', { name: 'Glavni meni' })
  if (info.project.name === 'mobile') {
    await expect(bottom).toBeVisible()
    await expect(side).toBeHidden()
    for (const item of MAIN) await expect(bottom.getByRole('link', { name: item }).or(bottom.getByRole('button', { name: item }))).toBeVisible()
  } else {
    await expect(side).toBeVisible()
    await expect(bottom).toBeHidden()
  }
})

test('član ne vidi stavke samo za administratora', async ({ page }, info) => {
  await login(page, 'jasmina')
  if (info.project.name === 'mobile') {
    await page.getByRole('navigation', { name: 'Donja navigacija' }).getByRole('button', { name: 'Dodaj' }).click()
  }
  for (const name of ['Uvoz izvoda', 'Prihod', 'Podešavanja']) {
    await expect(page.getByRole('link', { name, exact: true }).or(page.getByRole('menuitem', { name, exact: true }))).toHaveCount(0)
  }
})

test('aplikacija ima PWA manifest i noindex', async ({ page, request }) => {
  await page.goto('/prijava')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()
  const manifest = await (await request.get(href ?? '')).json()
  expect(manifest.name).toBe('Kućni budžet')
})
