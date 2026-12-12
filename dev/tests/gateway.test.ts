import { describe, expect, it } from 'vitest'
import { execSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { config } from 'dotenv'

config({ path: new URL('../.env.local', import.meta.url).pathname })
const URL_ = 'http://localhost:54321'
const ANON = process.env.ANON_KEY ?? ''

describe('gateway', () => {
  it('rejects a request without an apikey header', async () => {
    const res = await fetch(`${URL_}/rest/v1/locations`)
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ message: 'Invalid API key' })
  })

  it('rejects a wrong apikey', async () => {
    const res = await fetch(`${URL_}/rest/v1/locations`, { headers: { apikey: 'pogresan' } })
    expect(res.status).toBe(401)
  })

  it('forwards /auth/v1 to Auth with signup disabled', async () => {
    const res = await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: ANON } })
    expect(res.status).toBe(200)
    expect((await res.json()).disable_signup).toBe(true)
  })

  it('forwards /rest/v1 to PostgREST', async () => {
    const res = await fetch(`${URL_}/rest/v1/`, { headers: { apikey: ANON } })
    expect(res.status).toBe(200)
  })
})

describe('auth', () => {
  it('refuses self sign-up', async () => {
    const sb = createClient(URL_, ANON, { auth: { persistSession: false } })
    const { data, error } = await sb.auth.signUp({ email: 'neko@local', password: 'Lozinka-12345' })
    expect(error).not.toBeNull()
    expect(data.user).toBeNull()
  })

  it.each([
    ['negovan@local', process.env.NEGOVAN_PASSWORD],
    ['jasmina@local', process.env.JASMINA_PASSWORD],
  ])('signs in the seeded user %s', async (email, password) => {
    const sb = createClient(URL_, ANON, { auth: { persistSession: false } })
    const { data, error } = await sb.auth.signInWithPassword({ email, password: password ?? '' })
    expect(error).toBeNull()
    expect(data.session?.access_token).toBeTruthy()
  })

  it('rejects a wrong password', async () => {
    const sb = createClient(URL_, ANON, { auth: { persistSession: false } })
    const { error } = await sb.auth.signInWithPassword({ email: 'negovan@local', password: 'pogresna' })
    expect(error?.message).toBe('Invalid login credentials')
  })
})

describe('setup script', () => {
  it('is repeatable and reports readiness', () => {
    const out = execSync('bash dev/setup.sh', { cwd: new URL('../..', import.meta.url).pathname, encoding: 'utf8' })
    expect(out.trim().split('\n').at(-1)).toBe('mini Supabase spreman: http://localhost:54321')
  }, 180_000)
})
