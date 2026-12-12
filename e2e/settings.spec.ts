import { expect, test } from '@playwright/test'
import { login } from './helpers'

test.describe.configure({ mode: 'serial' })

test('administrator dodaje primaoca', async ({ page }, info) => {
  await login(page, 'negovan')
  await page.goto('/podesavanja/primaoci')
  await page.getByRole('button', { name: 'Dodaj primaoca' }).click()
  const name = `Test d.o.o. ${info.project.name}`
  await page.getByLabel('Naziv').fill(name)
  await page.getByLabel('Broj računa').fill('160-0000000000000-00')
  await page.getByLabel('Kategorija').selectOption({ label: 'Kuća, tehnika i nameštaj' })
  await page.getByLabel('Lokacija').selectOption({ label: 'Valjevo' })
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()
})

test('izmena primaoca se vidi u istoriji', async ({ page }, info) => {
  await login(page, 'negovan')
  await page.goto('/podesavanja/primaoci')
  await page.getByRole('listitem').filter({ hasText: `Test d.o.o. ${info.project.name}` }).getByRole('button', { name: 'Izmeni' }).click()
  await page.getByLabel('Lokacija').selectOption({ label: 'Vranje' })
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await page.getByRole('listitem').filter({ hasText: `Test d.o.o. ${info.project.name}` }).getByRole('button', { name: 'Istorija' }).click()
  const history = page.getByRole('region', { name: 'Istorija izmena' })
  await expect(history).toContainText('Lokacija')
  await expect(history).toContainText('Valjevo → Vranje')
  await expect(history).toContainText('Negovan Stanković')
})

test('administrator menja podrazumevanu lokaciju kartice', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto('/podesavanja/kartice')
  const card = page.getByRole('listitem').filter({ hasText: '1682' })
  await card.getByLabel('Podrazumevana lokacija').selectOption({ label: 'Zajedničko' })
  await card.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(card.getByText('Sačuvano')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('listitem').filter({ hasText: '1682' }).getByLabel('Podrazumevana lokacija')).toHaveValue('3')
  await page.getByRole('listitem').filter({ hasText: '1682' }).getByLabel('Podrazumevana lokacija').selectOption({ label: 'Vranje' })
  await page.getByRole('listitem').filter({ hasText: '1682' }).getByRole('button', { name: 'Sačuvaj' }).click()
})

test('nova kategorija postaje dostupna za izbor', async ({ page }, info) => {
  await login(page, 'negovan')
  await page.goto('/podesavanja/kategorije')
  const name = `Kućni ljubimci ${info.project.name}`
  await page.getByRole('button', { name: 'Dodaj kategoriju' }).click()
  await page.getByLabel('Naziv').fill(name)
  await page.getByLabel('Grupa').fill('Domaćinstvo')
  await page.getByLabel('Vrsta').selectOption({ label: 'Varijabilni OPEX' })
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  await page.goto('/podesavanja/primaoci')
  await page.getByRole('button', { name: 'Dodaj primaoca' }).click()
  await expect(page.getByLabel('Kategorija').locator('option', { hasText: name })).toHaveCount(1)
})

test('pravilo sa prioritetom 2 stoji iznad početnih', async ({ page }, info) => {
  await login(page, 'negovan')
  await page.goto('/podesavanja/pravila')
  const pattern = `MESARA TEST ${info.project.name.toUpperCase()}`
  await page.getByRole('button', { name: 'Dodaj pravilo' }).click()
  await page.getByLabel('Obrazac').fill(pattern)
  await page.getByLabel('Kategorija').selectOption({ label: 'Hrana i domaćinstvo' })
  await page.getByLabel('Lokacija').selectOption({ label: 'Vranje' })
  await page.getByLabel('Prioritet').fill('2')
  await page.getByRole('button', { name: 'Sačuvaj' }).click()
  const items = page.getByRole('list', { name: 'Pravila' }).getByRole('listitem')
  await expect(items.first()).toContainText(/MESARA TEST/)
})

test('administrator menja ulogu člana i to se beleži', async ({ page }) => {
  await login(page, 'negovan')
  await page.goto('/podesavanja/clanovi')
  const row = page.getByRole('listitem').filter({ hasText: 'Jasmina Stanković' })
  await row.getByLabel('Uloga').selectOption('admin')
  await row.getByRole('button', { name: 'Sačuvaj' }).click()
  await expect(row.getByText('Sačuvano')).toBeVisible()
  await row.getByLabel('Uloga').selectOption('member')
  await row.getByRole('button', { name: 'Sačuvaj' }).click()
  await row.getByRole('button', { name: 'Istorija' }).click()
  const history = page.getByRole('region', { name: 'Istorija izmena' })
  await expect(history).toContainText('member → admin')
  await expect(history).toContainText('admin → member')
})

test('član ne vidi podešavanja', async ({ page }) => {
  await login(page, 'jasmina')
  await page.goto('/podesavanja')
  await expect(page.getByRole('alert')).toContainText('Nemate pristup')
})
