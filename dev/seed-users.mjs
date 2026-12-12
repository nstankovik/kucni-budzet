// Pravi test korisnike preko Auth admin API-ja i postavlja ulogu administratora.
import { readFileSync } from 'node:fs'
const env = Object.fromEntries(readFileSync(new URL('./.env.local', import.meta.url), 'utf8')
  .split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
const BASE = 'http://localhost:54321'
const H = { apikey: env.SERVICE_ROLE_KEY, authorization: `Bearer ${env.SERVICE_ROLE_KEY}`, 'content-type': 'application/json' }

async function user(email, password, full_name) {
  const r = await fetch(`${BASE}/auth/v1/admin/users`, { method: 'POST', headers: H,
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name } }) })
  if (!r.ok) throw new Error(`${email}: ${r.status} ${await r.text()}`)
  return (await r.json()).id
}
const negovan = await user('negovan@local', env.NEGOVAN_PASSWORD, 'Negovan Stanković')
const jasmina = await user('jasmina@local', env.JASMINA_PASSWORD, 'Jasmina Stanković')

async function patch(path, body) {
  const r = await fetch(`${BASE}/rest/v1/${path}`, { method: 'PATCH', headers: { ...H, prefer: 'return=minimal' }, body: JSON.stringify(body) })
  return r.status
}
// Tabele postoje tek posle migracija (T2); pre toga se ovaj korak tiho preskače.
if ((await patch(`profiles?id=eq.${negovan}`, { role: 'admin' })) < 300) {
  await patch('cards?last4=eq.6429', { holder_id: negovan })
  await patch('cards?last4=eq.1682', { holder_id: jasmina })
}
