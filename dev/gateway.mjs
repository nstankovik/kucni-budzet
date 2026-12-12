// Mali gateway sa istim putanjama kao Supabase: /auth/v1 -> Auth, /rest/v1 -> PostgREST.
import http from 'node:http'
import { readFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync(new URL('./.env.local', import.meta.url), 'utf8')
    .split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
)
const KEYS = new Set([env.ANON_KEY, env.SERVICE_ROLE_KEY])
const ROUTES = [['/auth/v1', 9999], ['/rest/v1', 3000]]

function cors(req, res) {
  const origin = req.headers.origin
  if (origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    res.setHeader('access-control-allow-origin', origin)
    res.setHeader('vary', 'origin')
  }
  res.setHeader('access-control-allow-headers', 'authorization, apikey, content-type, prefer, range, x-client-info, accept-profile, content-profile, x-supabase-api-version')
  res.setHeader('access-control-allow-methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS')
  res.setHeader('access-control-expose-headers', 'content-range, content-location')
}

http.createServer((req, res) => {
  cors(req, res)
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
  const url = new URL(req.url ?? '/', 'http://x')
  if (url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok') }
  const apikey = req.headers.apikey ?? url.searchParams.get('apikey')
  if (!apikey || !KEYS.has(String(apikey))) {
    res.writeHead(401, { 'content-type': 'application/json' })
    return res.end(JSON.stringify({ message: 'Invalid API key' }))
  }
  const route = ROUTES.find(([p]) => url.pathname === p || url.pathname.startsWith(p + '/'))
  if (!route) { res.writeHead(404); return res.end() }
  const [prefix, port] = route
  const headers = { ...req.headers, host: `127.0.0.1:${port}` }
  if (prefix === '/rest/v1' && !headers.authorization) headers.authorization = `Bearer ${apikey}`
  const upstream = http.request(
    { host: '127.0.0.1', port, method: req.method, path: (url.pathname.slice(prefix.length) || '/') + url.search, headers },
    (up) => { res.writeHead(up.statusCode ?? 502, up.headers); up.pipe(res) },
  )
  upstream.on('error', () => { res.writeHead(502); res.end() })
  req.pipe(upstream)
}).listen(54321, '127.0.0.1')
