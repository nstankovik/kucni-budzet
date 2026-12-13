// Ček lista računa po lokaciji i mesecu (bez pristupa bazi): stavka ↔ račun ↔ uplata sa izvoda.
import { toPara } from '../lib/money'

export type ChecklistItem = { id: number; location_id: number; name: string; category_id: number; payee_id: number | null; sort: number }
export type ChecklistBill = { id: number; checklist_item_id: number | null; category_id: number; payee_id: number | null; location_id: number; period: string
  amount_due: string | null; amount_paid: string | null; paid_on: string | null; status: string }
export type ChecklistTx = { id: number; booked_on: string; amount_rsd: string; category_id: number | null; location_id: number; bill_id: number | null }
export type RowState = 'placeno' | 'delimicno' | 'duguje' | 'sa_izvoda' | 'prazno'
export type ChecklistRow = {
  item: ChecklistItem; bill: ChecklistBill | null; paid: number | null; due: number | null; date: string | null; state: RowState
  statement: { para: number; date: string; ids: number[] } | null
}

const para = (v: string | null) => (v == null ? null : toPara(v))
const bySort = (a: ChecklistItem, b: ChecklistItem) => a.sort - b.sort || a.id - b.id

/** Račun za stavku u mesecu: prvo onaj označen tom stavkom, pa račun iste lokacije, kategorije i (ako postoji) primaoca. */
function billFor(item: ChecklistItem, bills: ChecklistBill[], period: string, taken: Set<number>) {
  const same = bills.filter((b) => b.period === period && b.location_id === item.location_id && !taken.has(b.id))
  return same.find((b) => b.checklist_item_id === item.id)
    ?? same.find((b) => b.checklist_item_id == null && b.category_id === item.category_id && (b.payee_id == null || item.payee_id == null || b.payee_id === item.payee_id))
    ?? null
}

export function checklistRows(items: ChecklistItem[], bills: ChecklistBill[], txs: ChecklistTx[], locationId: number, month: string): ChecklistRow[] {
  const period = `${month}-01`
  const taken = new Set<number>()
  const usedTx = new Set<number>()
  return items.filter((i) => i.location_id === locationId).sort(bySort).map((item) => {
    const bill = billFor(item, bills, period, taken)
    if (bill) taken.add(bill.id)
    const own = txs.filter((t) => !usedTx.has(t.id) && t.booked_on.startsWith(month) && toPara(t.amount_rsd) < 0
      && (bill ? t.bill_id === bill.id : t.bill_id == null && t.category_id === item.category_id && t.location_id === item.location_id))
    own.forEach((t) => usedTx.add(t.id))
    const statement = own.length ? { para: -own.reduce((s, t) => s + toPara(t.amount_rsd), 0), date: own.map((t) => t.booked_on).sort().at(-1)!, ids: own.map((t) => t.id) } : null
    const paid = para(bill?.amount_paid ?? null), due = para(bill?.amount_due ?? null)
    const state: RowState = bill
      ? bill.status === 'placen' || bill.status === 'preplata' ? 'placeno' : bill.status === 'delimicno' ? 'delimicno' : 'duguje'
      : statement ? 'sa_izvoda' : 'prazno'
    return { item, bill, paid, due, date: bill?.paid_on ?? null, state, statement }
  })
}

const MONTHS = ['Januar', 'Februar', 'Mart', 'April', 'Maj', 'Jun', 'Jul', 'Avgust', 'Septembar', 'Oktobar', 'Novembar', 'Decembar']
const xlsDate = (iso: string | null) => (iso ? `${Number(iso.slice(8))}.${Number(iso.slice(5, 7))}.${iso.slice(0, 4)}.` : null)

/** Godišnja tabela jedne lokacije u rasporedu Računi.xlsx (godina, „Mesec“ + stavke, podzaglavlje, 12 meseci). */
export function exportGrid(items: ChecklistItem[], bills: ChecklistBill[], year: number): (string | number | null)[][] {
  const sorted = [...items].sort(bySort)
  const head: (string | null)[] = ['Mesec'], sub: (string | null)[] = [null]
  for (const i of sorted) { head.push(i.name, null, null); sub.push('Plaćen Iznos', 'Dugovanje', 'Datum') }
  const rows: (string | number | null)[][] = [[year], head, sub]
  MONTHS.forEach((name, m) => {
    const period = `${year}-${String(m + 1).padStart(2, '0')}-01`
    const taken = new Set<number>()
    const row: (string | number | null)[] = [name]
    for (const i of sorted) {
      const b = billFor(i, bills, period, taken)
      if (b) taken.add(b.id)
      const n = (v: string | null) => (v == null ? null : toPara(v) / 100)
      row.push(n(b?.amount_paid ?? null), n(b?.amount_due ?? null), xlsDate(b?.paid_on ?? null))
    }
    rows.push(row)
  })
  return rows
}
