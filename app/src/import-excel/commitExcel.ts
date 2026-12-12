// Upis računa iz Računi.xlsx i povezivanje sa već uvezenim uplatama sa izvoda (da se ništa ne broji dvaput).
import { supabase } from '../lib/supabase'
import { must } from '../lib/useAsync'
import { fromPara, toPara } from '../lib/money'
import type { ExcelBill } from './parseRacuniXlsx'

import { linkBillsToStatement } from '../bills/linkToStatement'

export const noteFor = (b: ExcelBill) => ['Excel', b.utility, ...b.flags.map((f) => ({ zbir: 'zbir iz ćelije', eur: 'u evrima', 'godina?': 'proveri godinu', 'kolona?': 'proveri kolonu' }[f] ?? f))].join(' · ')
const keyOf = (location: number, period: string, note: string | null) => `${location}|${period}|${note}`

export type ExcelSummary = { inserted: number; skipped: number; linked: number }

export async function commitExcel(bills: ExcelBill[], rates: Record<number, string>): Promise<ExcelSummary> {
  const cats = must(await supabase.from('categories').select('id, name')) as { id: number; name: string }[]
  const payees = must(await supabase.from('payees').select('id, name')) as { id: number; name: string }[]
  const catId = (n: string) => cats.find((c) => c.name === n)?.id ?? cats.find((c) => c.name === 'Za razvrstavanje')!.id
  const existing = must(await supabase.from('bills').select('location_id, period, note, amount_paid').eq('source', 'excel').is('deleted_at', null)) as { location_id: number; period: string; note: string | null; amount_paid: string | null }[]
  // Već uvezen = ista lokacija, mesec i stavka, iznos ±1 RSD (posle povezivanja sa izvodom iznos može dobiti pare).
  const seen = new Map<string, (number | null)[]>()
  for (const e of existing) { const k = keyOf(e.location_id, e.period, e.note); seen.set(k, [...(seen.get(k) ?? []), e.amount_paid == null ? null : toPara(e.amount_paid)]) }
  const already = (b: ExcelBill, note: string) => (seen.get(keyOf(b.location_id, b.period, note)) ?? []).some((p) => (p == null || b.amount_paid == null) ? p === b.amount_paid : Math.abs(p - b.amount_paid) <= 100)

  const rows = bills.map((b, i) => ({ b, i, note: noteFor(b) })).filter(({ b, note }) => !already(b, note))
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

  const linked = await linkBillsToStatement(inserted)
  return { inserted: inserted.length, skipped: bills.length - rows.length, linked }
}
