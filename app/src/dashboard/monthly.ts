// Mesečna analiza: svaki mesec izabrane godine prema istom mesecu prošle godine (PY) i prethodnom mesecu (PM).
import { isoDate, previousPeriod, samePeriodPY, type Period } from '../lib/dates'
import { passes, type ReportLine } from './report'
import type { Filters } from './filters'

export type MonthRow = {
  month: string; future: boolean; partial: boolean
  expense: number; expensePy: number; expensePm: number
  income: number; incomePy: number; incomePm: number
  result: number; resultPy: number; resultPm: number
}

const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate()

export function buildMonthly(expense: ReportLine[], income: ReportLine[], kindOf: (id: number | null) => string | undefined, f: Filters, year: number, asOf: Date): MonthRow[] {
  const exp = expense.filter((l) => passes(l, f, kindOf) && kindOf(l.category_id) !== 'interni')
  const inc = income.filter((l) => passes(l, f, kindOf))
  const sum = (lines: ReportLine[], p: Period, sign: number) => {
    const a = isoDate(p.from), b = isoDate(p.to)
    let s = 0
    for (const l of lines) if (l.day >= a && l.day <= b) s += sign * l.amount
    return s
  }
  const today = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate())
  return Array.from({ length: 12 }, (_, m) => {
    const from = new Date(year, m, 1)
    const end = new Date(year, m, daysIn(year, m))
    const future = from > today
    const partial = !future && end > today
    const cur: Period = { from, to: partial ? today : end }
    const py = samePeriodPY(cur), pm = previousPeriod(cur, 'MTD')!
    const r = {
      expense: sum(exp, cur, -1), expensePy: sum(exp, py, -1), expensePm: sum(exp, pm, -1),
      income: sum(inc, cur, 1), incomePy: sum(inc, py, 1), incomePm: sum(inc, pm, 1),
    }
    const zero = future ? 0 : 1
    return {
      month: `${year}-${String(m + 1).padStart(2, '0')}`, future, partial,
      expense: r.expense * zero, expensePy: r.expensePy, expensePm: r.expensePm * zero,
      income: r.income * zero, incomePy: r.incomePy, incomePm: r.incomePm * zero,
      result: (r.income - r.expense) * zero, resultPy: r.incomePy - r.expensePy, resultPm: (r.incomePm - r.expensePm) * zero,
    }
  })
}
