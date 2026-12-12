import { supabase } from '../lib/supabase'
import { must } from '../lib/useAsync'
import { toPara } from '../lib/money'

/** Koliko je gotovine podignuto u mesecu (po kartici) i koliko je već raspoređeno; lokacija podizanja kao predlog. */
export async function cashMonth(month: string, cardId: number | null, gotovinaId: number) {
  const from = `${month}-01`
  const [y, m] = month.split('-').map(Number)
  const to = new Date(y, m, 0).toLocaleDateString('sv-SE')
  let w = supabase.from('transactions').select('amount_rsd, location_id').eq('category_id', gotovinaId).gte('booked_on', from).lte('booked_on', to)
  let a = supabase.from('cash_allocations').select('amount_rsd').is('deleted_at', null).gte('day', from).lte('day', to)
  if (cardId) { w = w.eq('card_id', cardId); a = a.eq('card_id', cardId) } else { w = w.is('card_id', null); a = a.is('card_id', null) }
  const withdrawals = must(await w) as { amount_rsd: string; location_id: number }[]
  const allocations = must(await a) as { amount_rsd: string }[]
  const byLoc = new Map<number, number>()
  for (const x of withdrawals) byLoc.set(x.location_id, (byLoc.get(x.location_id) ?? 0) - toPara(x.amount_rsd))
  const sourceLocation = [...byLoc.entries()].sort((p, q) => q[1] - p[1])[0]?.[0] ?? null
  return {
    withdrawn: withdrawals.reduce((s, x) => s - toPara(x.amount_rsd), 0),
    allocated: allocations.reduce((s, x) => s + toPara(x.amount_rsd), 0),
    sourceLocation,
  }
}
