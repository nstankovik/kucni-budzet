// Povezuje upravo sačuvane račune sa već uvezenim uplatama sa izvoda, da se trošak ne broji dvaput.
import { supabase } from '../lib/supabase'
import { must } from '../lib/useAsync'
import { toPara } from '../lib/money'
import { linkBills } from '../import-excel/linkBills'

export type SavedBill = { id: number; category_id: number; payee_id: number | null; location_id: number; period: string; paid_on: string | null
  amount_paid: string | null; amount_due?: string | null; currency: string; payment_ref?: string | null }

/** Vraća broj povezanih računa. Gledaju se samo meseci pokriveni izvodom i uplate koje još nisu vezane za račun. */
export async function linkBillsToStatement(inserted: SavedBill[]): Promise<number> {
  const months = new Set((must(await supabase.from('coverage_months').select('month')) as { month: string }[]).map((m) => m.month))
  const covered = (b: SavedBill) => months.has(b.period) || (!!b.paid_on && months.has(`${b.paid_on.slice(0, 7)}-01`))
  const candidates = inserted.filter((b) => b.currency === 'RSD' && (b.amount_paid ?? b.amount_due) != null && covered(b))
  if (!candidates.length) return 0
  const from = candidates.reduce((m, b) => (b.period < m ? b.period : m), '9999-12-31')
  const txRows = must(await supabase.from('transactions').select('id, category_id, payee_id, amount_rsd, booked_on, location_source, counterparty, description')
    .eq('class', 'expense').is('bill_id', null).is('deleted_at', null).gte('booked_on', from)) as { id: number; category_id: number | null; payee_id: number | null; amount_rsd: string; booked_on: string; location_source: string; counterparty: string | null; description: string | null }[]
  const links = linkBills(
    candidates.map((b) => ({ key: String(b.id), category_id: b.category_id, payee_id: b.payee_id, para: toPara((b.amount_paid ?? b.amount_due)!), date: b.paid_on ?? b.period, ref: b.payment_ref })),
    txRows.map((t) => ({ id: t.id, category_id: t.category_id, payee_id: t.payee_id, para: toPara(t.amount_rsd), date: t.booked_on, text: [t.counterparty, t.description].filter(Boolean).join(' ') })),
  )
  for (const [billId, txId] of links) {
    const b = candidates.find((x) => String(x.id) === billId)!
    const t = txRows.find((x) => x.id === txId)!
    const patch: Record<string, unknown> = { bill_id: b.id }
    if (t.location_source !== 'manual') Object.assign(patch, { location_id: b.location_id, location_source: 'bill' })
    must(await supabase.from('transactions').update(patch).eq('id', txId))
    // Račun nađen na izvodu je plaćen tim iznosom i tog dana.
    // Račun nađen na izvodu je plaćen; iznos se upisuje samo ako ga račun nema (zaokružen iznos sa računa ostaje).
    must(await supabase.from('bills').update({ status: 'placen', paid_on: b.paid_on ?? t.booked_on, ...(b.amount_paid == null ? { amount_paid: Math.abs(toPara(t.amount_rsd)) / 100 } : {}) }).eq('id', b.id))
  }
  return links.size
}
