import { expect, test } from '@playwright/test'
import { db, login } from './helpers'

test.describe.configure({ mode: 'serial' })
async function q(sql: string, params: unknown[] = []) { const c = await db(); const r = await c.query(sql, params); await c.end(); return r.rows }

test('administrator dodaje novu karticu u podešavanjima, a duplikat se odbija', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'menja bazu; radi se jednom')
  await q(`delete from cards where last4 = '4321'`)
  await login(page, 'negovan')
  await page.goto('/podesavanja/kartice')
  const form = page.getByRole('form', { name: 'Nova kartica' })
  await form.getByLabel('Poslednje 4 cifre').fill('4321')
  await form.getByLabel('Vrsta').selectOption('Visa')
  await form.getByLabel('Vlasnik').fill('Probni Vlasnik')
  await form.getByLabel('Podrazumevana lokacija').selectOption({ label: 'Zajedničko' })
  await form.getByRole('button', { name: 'Dodaj karticu' }).click()
  await expect(page.getByRole('status')).toContainText('Dodata kartica …4321.')
  await expect(page.getByRole('list', { name: 'Kartice' })).toContainText('Visa …4321')
  expect(await q(`select brand, holder_name, default_location_id from cards where last4='4321'`)).toEqual([{ brand: 'Visa', holder_name: 'Probni Vlasnik', default_location_id: 3 }])

  await form.getByLabel('Poslednje 4 cifre').fill('6429')
  await form.getByLabel('Vlasnik').fill('X')
  await form.getByRole('button', { name: 'Dodaj karticu' }).click()
  await expect(form.getByRole('alert')).toHaveText('Kartica …6429 već postoji.')
})

test.describe('nepoznata kartica na izvodu', () => {
  test.beforeAll(async () => { await q(`update cards set last4 = '9429' where last4 = '6429'`) })
  test.afterAll(async () => {
    await q(`delete from cards where last4 = '6429' and holder_name = 'Probni Vlasnik 2'`)
    await q(`update cards set last4 = '6429' where last4 = '9429'`)
  })

  test('pregled uvoza nudi dodavanje kartice i povezuje njene stavke', async ({ page }, info) => {
    test.skip(info.project.name === 'mobile')
    await login(page, 'negovan')
    await page.goto('/uvoz')
    await page.getByLabel('PDF izvod').setInputFiles(new URL('./fixtures/izvod-sinteticki.pdf', import.meta.url).pathname)
    const box = page.getByRole('region', { name: 'Nepoznata kartica …6429' })
    await expect(box).toContainText('(2 stavki)')
    await box.getByLabel('Vlasnik').fill('Probni Vlasnik 2')
    await box.getByRole('button', { name: 'Dodaj karticu' }).click()
    await expect(box).toHaveCount(0)
    expect(await q(`select count(*)::int n from cards where last4='6429'`)).toEqual([{ n: 1 }])
  })
})

test('članica ne vidi formu za novu karticu', async ({ page }) => {
  await login(page, 'jasmina')
  await page.goto('/podesavanja/kartice')
  await expect(page.getByRole('form', { name: 'Nova kartica' })).toHaveCount(0)
})
