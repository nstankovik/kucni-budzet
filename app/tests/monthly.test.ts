import { describe, expect, it } from 'vitest'
import { isoDate, period, previousPeriod } from '../src/lib/dates'
import { buildMonthly } from '../src/dashboard/monthly'
import type { ReportLine } from '../src/dashboard/report'
import type { Filters } from '../src/dashboard/filters'

const iso = (p: { from: Date; to: Date } | null) => p && [isoDate(p.from), isoDate(p.to)]

describe('previousPeriod', () => {
  it('ceo mesec → ceo prethodni mesec', () => {
    expect(iso(previousPeriod(period('MTD', new Date(2026, 2, 10), new Date(2026, 11, 1)), 'MTD'))).toEqual(['2026-02-01', '2026-02-28'])
  })
  it('mesec u toku → prethodni mesec do istog dana', () => {
    expect(iso(previousPeriod(period('MTD', new Date(2026, 2, 10), new Date(2026, 2, 10)), 'MTD'))).toEqual(['2026-02-01', '2026-02-10'])
  })
  it('januar → decembar prethodne godine; 31. dan se svodi na kraj kraćeg meseca', () => {
    expect(iso(previousPeriod(period('MTD', new Date(2026, 0, 5), new Date(2026, 5, 1)), 'MTD'))).toEqual(['2025-12-01', '2025-12-31'])
    expect(iso(previousPeriod({ from: new Date(2026, 2, 1), to: new Date(2026, 2, 30) }, 'MTD'))).toEqual(['2026-02-01', '2026-02-28'])
  })
  it('kvartal → prethodni kvartal; YTD nema PM', () => {
    expect(iso(previousPeriod(period('QTD', new Date(2026, 4, 1), new Date(2026, 11, 1)), 'QTD'))).toEqual(['2026-01-01', '2026-03-31'])
    expect(previousPeriod(period('YTD', new Date(2026, 4, 1)), 'YTD')).toBeNull()
  })
})

const NO_FILTER: Filters = { period: 'MTD', ref: '2026-03-10', location: null, card: null, kind: null } as unknown as Filters
const line = (day: string, amount: number, o: Partial<ReportLine> = {}): ReportLine => ({ day, amount, location_id: 1, category_id: 1, card_id: null, kind: 'kartica', ...o })
const kindOf = (id: number | null) => (id === 9 ? 'interni' : 'opex_varijabilni')

describe('buildMonthly', () => {
  const expense = [line('2026-01-15', -10000), line('2025-01-20', -8000), line('2025-12-03', -5000), line('2026-02-02', -12000),
    line('2026-03-05', -3000), line('2026-03-25', -99999), line('2025-03-08', -2000), line('2025-03-20', -7777), line('2026-01-16', -444, { category_id: 9 })]
  const income = [line('2026-01-31', 50000), line('2025-01-31', 40000)]
  const rows = buildMonthly(expense, income, kindOf, NO_FILTER, 2026, new Date(2026, 2, 10))

  it('pravi 12 meseci; budući meseci su označeni', () => {
    expect(rows).toHaveLength(12)
    expect(rows.slice(2, 4).map((r) => [r.month, r.future])).toEqual([['2026-03', false], ['2026-04', true]])
  })
  it('poredi mesec sa istim mesecom prošle godine i prethodnim mesecom (rashodi pozitivni, bez internih)', () => {
    expect(rows[0]).toMatchObject({ month: '2026-01', expense: 10000, expensePy: 8000, expensePm: 5000, income: 50000, incomePy: 40000, result: 40000, resultPy: 32000 })
    expect(rows[1]).toMatchObject({ expense: 12000, expensePy: 0, expensePm: 10000 })
  })
  it('tekući mesec poredi samo do istog dana', () => {
    expect(rows[2]).toMatchObject({ month: '2026-03', expense: 3000, expensePy: 2000, expensePm: 12000 })
  })
  it('poštuje filter lokacije', () => {
    const r = buildMonthly([line('2026-01-15', -100, { location_id: 2 }), line('2026-01-15', -7)], [], kindOf, { ...NO_FILTER, location: 2 } as Filters, 2026, new Date(2026, 5, 1))
    expect(r[0].expense).toBe(100)
  })
})
