import { supabase } from '../lib/supabase'
import { must } from '../lib/useAsync'

export type Bill = {
  id: number; payee_id: number | null; category_id: number; location_id: number; period: string
  amount_due: string | null; amount_paid: string | null; currency: string; due_on: string | null; paid_on: string | null
  status: 'neplacen' | 'delimicno' | 'placen' | 'preplata'; source: 'excel' | 'rucno'; note: string | null; payment_ref: string | null
  created_by: string | null; deleted_at: string | null; payees: { name: string } | null
}

export const BILL_COLUMNS = 'id, payee_id, category_id, location_id, period, amount_due, amount_paid, currency, due_on, paid_on, status, source, note, payment_ref, created_by, deleted_at, payees(name)'

export async function listBills(month: string, status: string) {
  let q = supabase.from('bills').select(BILL_COLUMNS).is('deleted_at', null).eq('period', `${month}-01`).order('id', { ascending: false })
  if (status) q = q.eq('status', status)
  return must(await q) as unknown as Bill[]
}

export async function getBill(id: number) {
  return must(await supabase.from('bills').select(BILL_COLUMNS).eq('id', id).single()) as unknown as Bill
}
