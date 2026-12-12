import { expect, type Page } from '@playwright/test'
import { authenticator } from 'otplib'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import pg from 'pg'

export const USERS = {
  negovan: { email: 'negovan@local', password: process.env.NEGOVAN_PASSWORD ?? '' },
  jasmina: { email: 'jasmina@local', password: process.env.JASMINA_PASSWORD ?? '' },
}
const SECRET_FILE = new URL('./.auth/totp-negovan', import.meta.url).pathname

export function totp(secret: string) {
  return authenticator.generate(secret)
}

/** Unosi email i lozinku. */
export async function enterPassword(page: Page, who: keyof typeof USERS) {
  await page.goto('/prijava')
  await page.getByLabel('Email').fill(USERS[who].email)
  await page.getByLabel('Lozinka').fill(USERS[who].password)
  await page.getByRole('button', { name: 'Prijavi se' }).click()
}

/** Prijavljuje korisnika do Početne; za administratora uključuje ili unosi TOTP. */
export async function login(page: Page, who: keyof typeof USERS) {
  await enterPassword(page, who)
  if (who === 'negovan') {
    const enroll = page.getByRole('heading', { name: 'Uključite dvostepenu prijavu' })
    const verify = page.getByRole('heading', { name: 'Kod iz aplikacije' })
    await expect(enroll.or(verify)).toBeVisible()
    let secret: string
    if (await enroll.isVisible()) {
      secret = (await page.getByTestId('totp-secret').textContent())?.trim() ?? ''
      mkdirSync(new URL('./.auth/', import.meta.url).pathname, { recursive: true })
      writeFileSync(SECRET_FILE, secret)
    } else {
      secret = readFileSync(SECRET_FILE, 'utf8')
    }
    await page.getByLabel('Šestocifreni kod').fill(totp(secret))
    await page.getByRole('button', { name: 'Potvrdi' }).click()
  }
  await expect(page.getByRole('heading', { name: 'Početna' })).toBeVisible()
}

export const hasSavedSecret = () => existsSync(SECRET_FILE)

export async function db() {
  const c = new pg.Client({ host: '127.0.0.1', database: 'kucni_budzet', user: 'postgres', password: process.env.PG_PASSWORD })
  await c.connect()
  return c
}

/** Token prijavljenog korisnika (za direktne API pozive u testovima privatnosti). */
export async function tokenFor(who: keyof typeof USERS): Promise<string> {
  const r = await fetch('http://localhost:54321/auth/v1/token?grant_type=password', {
    method: 'POST', headers: { apikey: process.env.ANON_KEY ?? '', 'content-type': 'application/json' },
    body: JSON.stringify(USERS[who]),
  })
  return (await r.json()).access_token
}

/** Upisuje transakciju direktno u bazu (kao da je došla sa izvoda). */
export async function insertTx(row: Record<string, unknown>) {
  const c = await db()
  const full = { amount_rsd: row.amount, kind: 'kartica', class: 'expense', source: 'izvod', location_id: 1, ...row }
  const keys = Object.keys(full)
  const r = await c.query(`insert into transactions (${keys}) values (${keys.map((_, i) => `$${i + 1}`)}) returning id`, Object.values(full))
  await c.end()
  return r.rows[0].id as number
}

export async function idOf(sql: string, params: unknown[] = []) {
  const c = await db(); const r = await c.query(sql, params); await c.end()
  return r.rows[0]?.id as number
}
