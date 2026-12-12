// Spajanje stavki sa izvoda sa već unetim stavkama (odluka 11), da se ništa ne broji dvaput.
import type { ParsedTxn } from '../import-izvod/types'
import { base } from '../import-izvod/reconcile'
import { refIn } from '../import-excel/linkBills'

export type Target =
  | { type: 'cheque'; id: number }
  | { type: 'pair'; id: number }
  | { type: 'manual'; id: number }
  | { type: 'bill'; id: number; location_id: number; category_id: number }

export type MatchResult = { kind: 'none' } | { kind: 'match'; target: Target } | { kind: 'ambiguous'; candidates: Target[] }

export type MatchCtx = {
  cheques: { id: number; number: string }[]
  manual: { id: number; para: number; card4?: string | null; date: string }[]
  bills: { id: number; payee_id: number | null; category_id: number; location_id: number; period: string; paid_on: string | null; para: number; linked?: boolean; ref?: string | null }[]
  counterparts: { id: number; dedupeKey: string }[]
}

const DAY = 86_400_000
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY
const MANUAL_DAYS = 3
const BILL_DAYS = 20
const BILL_TOLERANCE = 100 // 1 RSD u parama
const REF_DAYS = 60

function pick(targets: Target[]): MatchResult {
  if (targets.length === 1) return { kind: 'match', target: targets[0] }
  if (targets.length > 1) return { kind: 'ambiguous', candidates: targets }
  return { kind: 'none' }
}

export function findMatches(t: ParsedTxn, hint: { categoryId?: number; payeeId?: number | null }, ctx: MatchCtx): MatchResult {
  if (t.kind === 'cek' && t.chequeNumber) {
    return pick(ctx.cheques.filter((c) => c.number === t.chequeNumber).map((c) => ({ type: 'cheque', id: c.id })))
  }
  if (t.kind === 'konverzija') {
    const b = base(t.dedupeKey)
    return pick(ctx.counterparts.filter((c) => c.dedupeKey !== t.dedupeKey && base(c.dedupeKey) === b).map((c) => ({ type: 'pair', id: c.id })))
  }
  const manual = ctx.manual.filter((m) => m.para === t.paraRsd && days(m.date, t.date) <= MANUAL_DAYS && (!m.card4 || m.card4 === t.card4))
  if (manual.length) return pick(manual.map((m) => ({ type: 'manual', id: m.id })))
  if (t.paraRsd >= 0) return { kind: 'none' }
  const text = [t.counterparty, t.description].filter(Boolean).join(' ')
  const byRef = ctx.bills.filter((b) => !b.linked && refIn(text, b.ref) && Math.abs(Math.abs(t.paraRsd) - b.para) <= BILL_TOLERANCE && days(b.paid_on ?? b.period, t.date) <= REF_DAYS)
  if (byRef.length) return pick(byRef.map((b) => ({ type: 'bill', id: b.id, location_id: b.location_id, category_id: b.category_id })))
  const bills = ctx.bills.filter((b) => !b.linked
    && ((hint.payeeId != null && b.payee_id === hint.payeeId) || (hint.categoryId != null && b.category_id === hint.categoryId))
    && Math.abs(Math.abs(t.paraRsd) - b.para) <= BILL_TOLERANCE
    && days(b.paid_on ?? b.period, t.date) <= BILL_DAYS)
  return pick(bills.map((b) => ({ type: 'bill', id: b.id, location_id: b.location_id, category_id: b.category_id })))
}
