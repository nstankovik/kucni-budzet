import { expect, test } from '@playwright/test'
import { enterPassword, hasSavedSecret, login, totp } from './helpers'
import { readFileSync } from 'node:fs'

test.describe('prijava', () => {
  test('neprijavljen korisnik ide na prijavu i ne vidi podatke', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Prijava' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Početna' })).toHaveCount(0)
  })

  test('administrator mora da uključi ili unese TOTP pre ulaska', async ({ page }) => {
    await enterPassword(page, 'negovan')
    const enroll = page.getByRole('heading', { name: 'Uključite dvostepenu prijavu' })
    const verify = page.getByRole('heading', { name: 'Kod iz aplikacije' })
    await expect(enroll.or(verify)).toBeVisible()
    if (await enroll.isVisible()) await expect(page.getByRole('img', { name: 'QR kod za aplikaciju za autentifikaciju' })).toBeVisible()
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Početna' })).toHaveCount(0)
  })

  test('administrator sa ispravnim kodom ulazi na Početnu', async ({ page }) => {
    await login(page, 'negovan')
    await expect(page.getByRole('heading', { name: 'Početna' })).toBeVisible()
  })

  test('pogrešan TOTP kod prikazuje grešku', async ({ page }) => {
    test.skip(!hasSavedSecret(), 'TOTP još nije uključen')
    await enterPassword(page, 'negovan')
    await expect(page.getByRole('heading', { name: 'Kod iz aplikacije' })).toBeVisible()
    const good = totp(readFileSync(new URL('./.auth/totp-negovan', import.meta.url).pathname, 'utf8'))
    await page.getByLabel('Šestocifreni kod').fill(good === '000000' ? '111111' : '000000')
    await page.getByRole('button', { name: 'Potvrdi' }).click()
    await expect(page.getByRole('alert')).toContainText('Pogrešan kod')
    await expect(page.getByRole('heading', { name: 'Kod iz aplikacije' })).toBeVisible()
  })

  test('član ulazi samo sa lozinkom', async ({ page }) => {
    await login(page, 'jasmina')
  })
})
