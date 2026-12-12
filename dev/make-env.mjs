// Pravi dev/.env.local sa slučajnim tajnama i JWT ključevima (kao Supabase anon/service_role).
import { randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
const rnd = (n) => randomBytes(n).toString('base64url')
const secret = rnd(32)
const key = (role) => jwt.sign({ role, iss: 'supabase-local' }, secret, { expiresIn: '10y' })
const out = {
  JWT_SECRET: secret, ANON_KEY: key('anon'), SERVICE_ROLE_KEY: key('service_role'),
  AUTHENTICATOR_PASSWORD: rnd(18), AUTH_ADMIN_PASSWORD: rnd(18),
  NEGOVAN_PASSWORD: `Ng-${rnd(12)}`, JASMINA_PASSWORD: `Js-${rnd(12)}`, PG_PASSWORD: rnd(18),
}
for (const [k, v] of Object.entries(out)) console.log(`${k}=${v}`)
