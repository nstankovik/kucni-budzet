// Finansijski izveštaj kao bilans uspeha (odluka 10): MTD/QTD i YTD, svaki sa istim periodom prošle godine.
import { isoDate, period, previousPeriod, samePeriodPY, type Period, type PeriodKind } from '../lib/dates'
import type { Filters } from './filters'

export type ReportLine = { day: string; location_id: number; category_id: number | null; card_id: number | null; kind: string; amount: number
  transaction_id?: number | null; bill_id?: number | null; merchant?: string | null }
export type Cols = { cur: number; py: number; delta: number; deltaPct: number | null; ytd: number; ytdPy: number; ytdDelta: number; ytdDeltaPct: number | null; pm: number; pmDelta: number; pmDeltaPct: number | null }
export type Row = { category_id: number; name: string; cols: Cols }
export type Group = { kind: string; label: string; cols: Cols; rows: Row[] }
export type Report = {
  periodKind: PeriodKind; periods: { cur: Period; py: Period; pm: Period | null; ytd: Period; ytdPy: Period }; groups: Group[]; showIncome: boolean
  totals: { income: Cols; expense: Cols; result: Cols; savingsRate: { cur: number | null; py: number | null; ytd: number | null; ytdPy: number | null } }
}

export const GROUP_ORDER: [string, string][] = [
  ['prihod', 'Prihodi'], ['opex_fiksni', 'Fiksni OPEX'], ['opex_varijabilni', 'Varijabilni OPEX'], ['povremeni', 'Povremeni troškovi'],
  ['gotovina', 'Gotovina i nepoznato'], ['bankarski', 'Bankarski troškovi'], ['ostalo', 'Ostalo (za razvrstavanje)'],
]

const pct = (cur: number, py: number) => (py === 0 ? null : Math.round(((cur - py) / Math.abs(py)) * 1000) / 10)
const inside = (day: string, p: Period) => day >= isoDate(p.from) && day <= isoDate(p.to)

type Sums = { cur: number; py: number; ytd: number; ytdPy: number; pm?: number }
export function makeCols(values: Sums): Cols {
  const pm = values.pm ?? 0
  return { ...values, pm, pmDelta: values.cur - pm, pmDeltaPct: pct(values.cur, pm), delta: values.cur - values.py, deltaPct: pct(values.cur, values.py), ytdDelta: values.ytd - values.ytdPy, ytdDeltaPct: pct(values.ytd, values.ytdPy) }
}

export function passes(l: ReportLine, f: Filters, catKind: (id: number | null) => string | undefined) {
  if (f.location && l.location_id !== f.location) return false
  if (f.card && l.card_id !== f.card) return false
  if (f.kind === 'gotovina') return catKind(l.category_id) === 'gotovina'
  if (f.kind && l.kind !== f.kind) return false
  return true
}

export function buildReport(expense: ReportLine[], income: ReportLine[], cats: { id: number; name: string; kind: string }[], f: Filters, today: Date,
  opts: { incomeVisible?: boolean } = {}): Report {
  const ref = new Date(`${f.ref}T12:00:00`)
  const cur = period(f.period, ref, today)
  const ytd = period('YTD', ref, today)
  const periods = { cur, py: samePeriodPY(cur), pm: previousPeriod(cur, f.period), ytd, ytdPy: samePeriodPY(ytd) }
  const catOf = new Map(cats.map((c) => [c.id, c]))
  const kindOf = (id: number | null) => (id == null ? 'ostalo' : catOf.get(id)?.kind ?? 'ostalo')
  const showIncome = opts.incomeVisible ?? income.length > 0

  const sums = new Map<string, Required<Sums>>()
  const add = (key: string, l: ReportLine, sign: number) => {
    const s = sums.get(key) ?? { cur: 0, py: 0, ytd: 0, ytdPy: 0, pm: 0 }
    const v = sign * l.amount
    if (inside(l.day, periods.cur)) s.cur += v
    if (inside(l.day, periods.py)) s.py += v
    if (periods.pm && inside(l.day, periods.pm)) s.pm += v
    if (inside(l.day, periods.ytd)) s.ytd += v
    if (inside(l.day, periods.ytdPy)) s.ytdPy += v
    sums.set(key, s)
  }
  for (const l of expense) if (passes(l, f, kindOf) && kindOf(l.category_id) !== 'interni') add(`${kindOf(l.category_id)}|${l.category_id ?? 0}`, l, -1)
  if (showIncome) for (const l of income) if (passes(l, f, kindOf)) add(`prihod|${l.category_id ?? 0}`, l, 1)

  const zero = { cur: 0, py: 0, ytd: 0, ytdPy: 0, pm: 0 }
  const plus = (a: typeof zero, b: typeof zero) => ({ cur: a.cur + b.cur, py: a.py + b.py, ytd: a.ytd + b.ytd, ytdPy: a.ytdPy + b.ytdPy, pm: a.pm + b.pm })
  const groups: Group[] = []
  let incomeSum = zero, expenseSum = zero
  for (const [kind, label] of GROUP_ORDER) {
    if (kind === 'prihod' && !showIncome) continue
    const entries = [...sums.entries()].filter(([k]) => k.startsWith(`${kind}|`))
    if (!entries.length) continue
    const rows = entries.map(([k, v]) => { const id = Number(k.split('|')[1]); return { category_id: id, name: catOf.get(id)?.name ?? 'Za razvrstavanje', cols: makeCols(v) } })
      .sort((a, b) => b.cols.cur - a.cols.cur || b.cols.ytd - a.cols.ytd)
    const total = entries.reduce((s, [, v]) => plus(s, v), zero)
    if (kind === 'prihod') incomeSum = total; else expenseSum = plus(expenseSum, total)
    groups.push({ kind, label, cols: makeCols(total), rows })
  }
  const result = { cur: incomeSum.cur - expenseSum.cur, py: incomeSum.py - expenseSum.py, pm: incomeSum.pm - expenseSum.pm, ytd: incomeSum.ytd - expenseSum.ytd, ytdPy: incomeSum.ytdPy - expenseSum.ytdPy }
  const rate = (r: number, i: number) => (i > 0 ? Math.round((r / i) * 1000) / 10 : null)
  return {
    periodKind: f.period, periods, groups, showIncome,
    totals: {
      income: makeCols(incomeSum), expense: makeCols(expenseSum), result: makeCols(result),
      savingsRate: { cur: rate(result.cur, incomeSum.cur), py: rate(result.py, incomeSum.py), ytd: rate(result.ytd, incomeSum.ytd), ytdPy: rate(result.ytdPy, incomeSum.ytdPy) },
    },
  }
}
