// Stavke iza jednog iznosa u izveštaju (kategorija ili grupa, period) — za pregled bez izmena.
import { isoDate, type Period } from '../lib/dates'
import type { ReportLine } from './report'

export type DetailTarget = { category?: number; group?: string }
type Line = Pick<ReportLine, 'day' | 'amount' | 'category_id'> & Partial<ReportLine>

export function detailLines<L extends Line>(src: { expense: L[]; income: L[] }, t: DetailTarget, p: Period, kindOf: (id: number | null) => string | undefined) {
  const income = t.group === 'prihod' || (t.category != null && kindOf(t.category) === 'prihod')
  const from = isoDate(p.from), to = isoDate(p.to)
  const lines = (income ? src.income : src.expense)
    .filter((l) => l.day >= from && l.day <= to)
    .filter((l) => (t.category != null ? l.category_id === t.category : kindOf(l.category_id) === t.group))
    .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0))
  const total = lines.reduce((s, l) => s + (income ? l.amount : -l.amount), 0)
  return { lines, total, income }
}
