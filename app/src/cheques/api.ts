import { supabase } from '../lib/supabase'
import { must } from '../lib/useAsync'

export type Cheque = { id: number; number: string; issued_on: string; recipient: string; purpose: string | null; amount: string | null
  category_id: number | null; location_id: number | null; realized: boolean }

export async function listCheques(): Promise<Cheque[]> {
  const rows = must(await supabase.from('cheques').select('id, number, issued_on, recipient, purpose, amount, category_id, location_id')
    .is('deleted_at', null).order('issued_on', { ascending: false })) as Omit<Cheque, 'realized'>[]
  const used = must(await supabase.from('transactions').select('cheque_id').not('cheque_id', 'is', null)) as { cheque_id: number }[]
  const realized = new Set(used.map((u) => u.cheque_id))
  return rows.map((r) => ({ ...r, realized: realized.has(r.id) }))
}
