import { expect, test } from '@playwright/test'

test('API bez prijave ne daje podatke', async ({ request }) => {
  const res = await request.get('http://localhost:54321/rest/v1/transactions?select=*', {
    headers: { apikey: process.env.ANON_KEY ?? '' },
  })
  if (res.status() === 200) expect(await res.json()).toEqual([])
  else expect([401, 403]).toContain(res.status())
})
