// Upis računa iz Računi.xlsx i povezivanje sa već uvezenim uplatama sa izvoda (da se ništa ne broji dvaput).
import { supabase } from '../lib/supabase'
import { must } from '../lib/useAsync'
import { fromPara, toPara } from '../lib/money'
import type { ExcelBill } from './parseRacuniXlsx'

import { linkBills } from './linkBills'

export const noteFor = (b: ExcelBill) => ['Excel', b.utility, ...b.flags.map((f) => ({ zbir: 'zbir iz ćelije', eur: 'u evrima', 'godina?': 'proveri godinu', 'kolona?': 'proveri kolonu' }[f] ?? f))].join(' · ')
const keyOf = (location: number, period: string, note: string | null, paid: number | null) => `${location}|${period}|${note}|${paid}`

export type ExcelSummary = { inserted: number; skipped: number; linked: number }

export async function commitExcel(bills: ExcelBill[], rates: Record<number, string>): Promise<ExcelSummary> {
  const cats = must(await supabase.from('categories').select('id, name')) as { id: number; name: string }[]
  const payees = must(await supabase.from('payees').select('id, name')) as { id: number; name: string }[]
  const catId = (n: string) => cats.find((c) => c.name === n)?.id ?? cats.find((c) => c.name === 'Za razvrstavanje')!.id
  const existing = must(await supabase.from('bills').select('location_id, period, note, amount_paid').eq('source', 'excel').is('deleted_at', null)) as { location_id: number; period: string; note: string | null; amount_paid: string | null }[]
  const seen = new Set(existing.map((e) => keyOf(e.location_id, e.period, e.note, e.amount_paid == null ? null : toPara(e.amount_paid))))

  const rows = bills.map((b, i) => ({ b, i, note: noteFor(b) })).filter(({ b, note }) => !seen.has(keyOf(b.location_id, b.period, note, b.amount_paid)))
  const payload = rows.map(({ b, i, note }) => ({
    category_id: catId(b.category), payee_id: payees.find((p) => p.name === b.payee)?.id ?? null, location_id: b.location_id, period: b.period,
    amount_due: b.amount_due == null ? null : fromPara(b.amount_due), amount_paid: b.amount_paid == null ? null : fromPara(b.amount_paid),
    currency: b.currency, fx_rate: b.currency === 'EUR' ? Number(String(rates[i]).replace(',', '.')) : null,
    paid_on: b.paid_on, status: b.status, source: 'excel' as const, note,
  }))
  const inserted: { id: number; category_id: number; payee_id: number | null; location_id: number; period: string; paid_on: string | null; amount_paid: string | null; currency: string }[] = []
  for (let k = 0; k < payload.length; k += 500) {
    inserted.push(...(must(await supabase.from('bills').insert(payload.slice(k, k + 500)).select('id, category_id, payee_id, location_id, period, paid_on, amount_paid, currency')) as typeof inserted))
  }

  // Povezivanje sa uplatama samo u mesecima pokrivenim izvodom.
  const months = new Set((must(await supabase.from('coverage_months').select('month')) as { month: string }[]).map((m) => m.month))
  const candidates = inserted.filter((b) => b.currency === 'RSD' && b.amount_paid != null && months.has(b.period))
  let linked = 0
  if (candidates.length) {
    const from = candidates.reduce((m, b) => (b.period < m ? b.period : m), '9999-12-31')
    const txRows = must(await supabase.from('transactions').select('id, category_id, payee_id, amount_rsd, booked_on, location_source')
      .eq('class', 'expense').is('bill_id', null).is('deleted_at', null).gte('booked_on', from)) as { id: number; category_id: number | null; payee_id: number | null; amount_rsd: string; booked_on: string; location_source: string }[]
    const links = linkBills(
      candidates.map((b) => ({ key: String(b.id), category_id: b.category_id, payee_id: b.payee_id, para: toPara(b.amount_paid), date: b.paid_on ?? b.period })),
      txRows.map((t) => ({ id: t.id, category_id: t.category_id, payee_id: t.payee_id, para: toPara(t.amount_rsd), date: t.booked_on })),
    )
    for (const [billId, txId] of links) {
      const b = candidates.find((x) => String(x.id) === billId)!
      const t = txRows.find((x) => x.id === txId)!
      const patch: Record<string, unknown> = { bill_id: b.id }
      if (t.location_source !== 'manual') Object.assign(patch, { location_id: b.location_id, location_source: 'bill' })
      must(await supabase.from('transactions').update(patch).eq('id', txId))
      linked++
    }
  }
  return { inserted: inserted.length, skipped: bills.length - rows.length, linked }
}
