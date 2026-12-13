// Ček lista: čitanje i upis (vrednosti se čuvaju kao računi).
import { supabase } from '../lib/supabase'
import { must } from '../lib/useAsync'
import { billStatus } from './status'
import { linkBillsToStatement, type SavedBill } from './linkToStatement'
import type { ChecklistBill, ChecklistItem, ChecklistRow, ChecklistTx } from './checklist'

const BILL_COLS = 'id, checklist_item_id, category_id, payee_id, location_id, period, amount_due, amount_paid, paid_on, status, currency, payment_ref'

export async function listItems() {
  return must(await supabase.from('checklist_items').select('id, location_id, name, category_id, payee_id, sort').is('deleted_at', null).order('sort')) as ChecklistItem[]
}

export async function loadMonth(locationId: number, month: string) {
  const [y, m] = month.split('-').map(Number)
  const to = new Date(y, m, 0).toLocaleDateString('sv-SE')
  const [bills, txs] = await Promise.all([
    supabase.from('bills').select(BILL_COLS).is('deleted_at', null).eq('location_id', locationId).eq('period', `${month}-01`).then(must),
    supabase.from('transactions').select('id, booked_on, amount_rsd, category_id, location_id, bill_id').eq('class', 'expense').is('deleted_at', null)
      .gte('booked_on', `${month}-01`).lte('booked_on', to).then(must),
  ])
  return { bills: bills as ChecklistBill[], txs: txs as ChecklistTx[] }
}

export async function loadYearBills(year: number) {
  return must(await supabase.from('bills').select(BILL_COLS).is('deleted_at', null).gte('period', `${year}-01-01`).lte('period', `${year}-12-01`)) as ChecklistBill[]
}

/** Upis reda: menja postojeći račun ili pravi novi; administratoru odmah povezuje račun sa uplatom sa izvoda. */
export async function saveRow(row: ChecklistRow, month: string, v: { paid: number | null; due: number | null; date: string | null }, isAdmin: boolean) {
  const values = {
    amount_paid: v.paid == null ? null : v.paid / 100, amount_due: v.due == null ? null : v.due / 100,
    paid_on: v.date || null, status: billStatus(v.due, v.paid),
  }
  const res = row.bill
    ? await supabase.from('bills').update({ ...values, checklist_item_id: row.item.id }).eq('id', row.bill.id).select(BILL_COLS).single()
    : await supabase.from('bills').insert({ ...values, checklist_item_id: row.item.id, category_id: row.item.category_id, payee_id: row.item.payee_id,
      location_id: row.item.location_id, period: `${month}-01`, source: 'rucno', note: `Ček lista · ${row.item.name}` }).select(BILL_COLS).single()
  const saved = must(res) as unknown as SavedBill
  if (isAdmin) { try { await linkBillsToStatement([saved]) } catch { /* ostaje na listi za usklađivanje */ } }
}

export async function addItem(locationId: number, name: string, categoryId: number, sort: number) {
  must(await supabase.from('checklist_items').insert({ location_id: locationId, name: name.trim(), category_id: categoryId, sort }))
}

export async function removeItem(id: number) {
  const { error, count } = await supabase.from('checklist_items').update({ deleted_at: new Date().toISOString() }, { count: 'exact' }).eq('id', id)
  if (error) throw new Error(error.message)
  if (count === 0) throw new Error('Nemate pravo da obrišete ovaj red.')
}

export async function exportChecklist(items: ChecklistItem[], locations: { id: number; name: string }[], year: number) {
  const [{ exportGrid }, XLSX, bills] = await Promise.all([import('./checklist'), import('xlsx'), loadYearBills(year)])
  const wb = XLSX.utils.book_new()
  for (const loc of locations) {
    const own = items.filter((i) => i.location_id === loc.id)
    if (!own.length) continue
    const grid = exportGrid(own, bills.filter((b) => b.location_id === loc.id), year)
    const ws = XLSX.utils.aoa_to_sheet(grid)
    ws['!merges'] = own.map((_, k) => ({ s: { r: 1, c: 1 + k * 3 }, e: { r: 1, c: 3 + k * 3 } }))
    ws['!cols'] = [{ wch: 11 }, ...own.flatMap(() => [{ wch: 13 }, { wch: 12 }, { wch: 11 }])]
    XLSX.utils.book_append_sheet(wb, ws, `Računi ${loc.name}`)
  }
  XLSX.writeFile(wb, `cek-lista-racuna-${year}.xlsx`)
}
