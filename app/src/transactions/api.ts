import { supabase } from '../lib/supabase'
import { must } from '../lib/useAsync'

export type Tx = {
  id: number; booked_on: string; amount: string; amount_rsd: string; currency: string; kind: string; card_id: number | null
  counterparty: string | null; merchant: string | null; description: string | null; category_id: number | null; category_source: string
  location_id: number; location_source: string; class: 'expense' | 'income' | 'internal'; bill_id: number | null; cheque_id: number | null
  source: string; transaction_splits: { id: number; location_id: number; amount_rsd: string }[]
}

export type TxFilters = { month: string; from?: string; to?: string; location?: string; card?: string; kind?: string; category?: string; categoryIds?: number[] }

export const TX_COLUMNS = 'id, booked_on, amount, amount_rsd, currency, kind, card_id, counterparty, merchant, description, category_id, category_source, location_id, location_source, class, bill_id, cheque_id, source, transaction_splits(id, location_id, amount_rsd)'

export async function listTransactions(f: TxFilters): Promise<Tx[]> {
  const [y, m] = f.month.split('-').map(Number)
  const from = f.from && f.to ? f.from : `${f.month}-01`
  const to = f.from && f.to ? f.to : new Date(y, m, 0).toLocaleDateString('sv-SE')
  let q = supabase.from('transactions').select(TX_COLUMNS).is('deleted_at', null)
    .gte('booked_on', from).lte('booked_on', to).order('booked_on', { ascending: false }).order('id', { ascending: false })
  if (f.location) q = q.eq('location_id', Number(f.location))
  if (f.card) q = q.eq('card_id', Number(f.card))
  if (f.kind) q = q.eq('kind', f.kind)
  if (f.category) q = q.eq('category_id', Number(f.category))
  else if (f.categoryIds) q = q.in('category_id', f.categoryIds)
  return must(await q) as unknown as Tx[]
}

export async function setLocation(ids: number[], location_id: number) {
  const { error } = await supabase.from('transactions').update({ location_id, location_source: 'manual' }).in('id', ids)
  if (error) throw new Error(error.message)
}

export async function setCategory(id: number, category_id: number) {
  const { error } = await supabase.from('transactions').update({ category_id, category_source: 'manual' }).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function saveSplits(id: number, parts: { location_id: number; para: number }[]) {
  const { error } = await supabase.rpc('set_splits', {
    tx: id, parts: parts.map((p) => ({ location_id: p.location_id, amount_rsd: (p.para / 100).toFixed(2) })),
  })
  if (error) throw new Error(error.message)
}

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Pravilo „uvek ovako“ (prioritet 2) i, po želji, primena na postojeće stavke koje nisu ručno postavljene. */
export async function makeRule(o: { name: string; location_id?: number; category_id?: number; applyExisting: boolean }) {
  const pattern = escapeRegex(o.name)
  const { error } = await supabase.from('rules').insert({
    pattern, merchant: o.name, priority: 2, source: 'user', location_id: o.location_id ?? null, category_id: o.category_id ?? null,
  })
  if (error) throw new Error(error.message)
  if (!o.applyExisting) return
  if (o.location_id) {
    const r = await supabase.from('transactions').update({ location_id: o.location_id, location_source: 'rule' })
      .neq('location_source', 'manual').filter('counterparty', 'imatch', pattern)
    if (r.error) throw new Error(r.error.message)
  }
  if (o.category_id) {
    const r = await supabase.from('transactions').update({ category_id: o.category_id, category_source: 'rule' })
      .neq('category_source', 'manual').filter('counterparty', 'imatch', pattern)
    if (r.error) throw new Error(r.error.message)
  }
}
