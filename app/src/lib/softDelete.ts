import { supabase } from './supabase'

export type TrashTable = 'transactions' | 'bills' | 'cheques' | 'cash_allocations' | 'payees' | 'rules'

/** Meko brisanje (odluka 19): red ostaje u bazi i može se vratiti 30 dana. */
export async function softDelete(table: TrashTable, id: number) {
  const { error, count } = await supabase.from(table).update({ deleted_at: new Date().toISOString() }, { count: 'exact' }).eq('id', id)
  if (error) throw new Error(error.message)
  if (count === 0) throw new Error('Nemate pravo da obrišete ovu stavku.')
}

export async function restore(table: TrashTable, id: number) {
  const { error, count } = await supabase.from(table).update({ deleted_at: null }, { count: 'exact' }).eq('id', id)
  if (error) throw new Error(error.message.includes('Rok za vraćanje') ? 'Rok za vraćanje (30 dana) je istekao.' : error.message)
  if (count === 0) throw new Error('Stavka se ne može vratiti.')
}
