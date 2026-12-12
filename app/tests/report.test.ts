import { describe, expect, it } from 'vitest'
import { buildReport, type ReportLine } from '../src/dashboard/report'

const CATS = [
  { id: 1, name: 'Plata', kind: 'prihod' }, { id: 2, name: 'Grejanje', kind: 'opex_fiksni' }, { id: 3, name: 'Hrana i domaćinstvo', kind: 'opex_varijabilni' },
  { id: 4, name: 'Registracija auta', kind: 'povremeni' }, { id: 5, name: 'Gotovina (bankomat)', kind: 'gotovina' }, { id: 6, name: 'Bankarske naknade', kind: 'bankarski' },
  { id: 7, name: 'Za razvrstavanje', kind: 'ostalo' },
]
const line = (o: Partial<ReportLine>): ReportLine => ({ day: '2026-12-05', location_id: 1, category_id: 3, card_id: null, kind: 'kartica', amount: -100000, ...o })
const today = new Date('2026-12-12T12:00:00')
const f = { period: 'MTD' as const, ref: '2026-12-12' }

describe('buildReport', () => {
  it('ređa grupe kao bilans uspeha', () => {
    const r = buildReport([2, 3, 4, 5, 6, 7].map((c) => line({ category_id: c })), [line({ category_id: 1, amount: 500000, kind: 'nalog' })], CATS, f, today)
    expect(r.groups.map((g) => g.kind)).toEqual(['prihod', 'opex_fiksni', 'opex_varijabilni', 'povremeni', 'gotovina', 'bankarski', 'ostalo'])
  })

  it('sabira po kategoriji i grupi u parama, rashode kao pozitivne troškove', () => {
    const r = buildReport([line({ amount: -100001 }), line({ amount: -200002 }), line({ category_id: 2, amount: -1019400 })], [], CATS, f, today)
    const varij = r.groups.find((g) => g.kind === 'opex_varijabilni')!
    expect(varij.cols.cur).toBe(300003)
    expect(varij.rows[0]).toMatchObject({ name: 'Hrana i domaćinstvo' })
    expect(r.totals.expense.cur).toBe(1319403)
  })

  it('računa rezultat i stopu štednje', () => {
    const r = buildReport([line({ amount: -24000000 })], [line({ category_id: 1, amount: 30000000, kind: 'nalog' })], CATS, f, today)
    expect(r.totals.result.cur).toBe(6000000)
    expect(r.totals.savingsRate.cur).toBe(20)
  })

  it('poredi MTD sa istim danima prošle godine', () => {
    const r = buildReport([line({ day: '2026-12-05' }), line({ day: '2025-12-05', amount: -40000 }), line({ day: '2025-12-20', amount: -999900 })], [], CATS, f, today)
    expect(r.totals.expense.cur).toBe(100000)
    expect(r.totals.expense.py).toBe(40000)
    expect(r.totals.expense.deltaPct).toBe(150)
  })

  it('vraća null za promenu u procentima kad nema prošle godine', () => {
    const r = buildReport([line({})], [], CATS, f, today)
    expect(r.totals.expense.deltaPct).toBeNull()
  })

  it('primenjuje filtere lokacije i kartice zajedno', () => {
    const lines = [line({ location_id: 2, card_id: 2, amount: -1000 }), line({ location_id: 2, card_id: 1, amount: -2000 }), line({ location_id: 1, card_id: 2, amount: -4000 })]
    const r = buildReport(lines, [], CATS, { ...f, location: 2, card: 2 }, today)
    expect(r.totals.expense.cur).toBe(1000)
  })

  it('daje QTD kolone za kvartal', () => {
    const r = buildReport([line({ day: '2026-10-15' }), line({ day: '2026-12-01' })], [], CATS, { ...f, period: 'QTD' }, today)
    expect(r.periodKind).toBe('QTD')
    expect(r.totals.expense.cur).toBe(200000)
  })

  it('izostavlja prihode i rezultat kada nema podataka o prihodima (član)', () => {
    const r = buildReport([line({})], [], CATS, f, today, { incomeVisible: false })
    expect(r.groups.some((g) => g.kind === 'prihod')).toBe(false)
    expect(r.showIncome).toBe(false)
  })

  it('daje ukupno jednako zbiru svih ulaznih redova, uključujući razvrstavanje i raspodele', () => {
    const lines = [line({ category_id: 7, amount: -123 }), line({ category_id: 3, kind: 'raspodela', amount: -5000 }), line({ category_id: 5, kind: 'raspodela', amount: 5000 }),
      line({ category_id: 5, amount: -20000 }), line({ kind: 'racun', amount: -777 })]
    const r = buildReport(lines, [], CATS, f, today)
    expect(r.totals.expense.cur).toBe(-lines.reduce((s, l) => s + l.amount, 0))
  })
})

describe('buildReport — prethodni mesec (PM)', () => {
  it('poredi tekući mesec do danas sa istim delom prethodnog meseca', () => {
    const r = buildReport([line({ amount: -50000 }), line({ day: '2026-11-10', amount: -40000 }), line({ day: '2026-11-20', amount: -9999 })], [], CATS, f, today)
    expect(r.totals.expense).toMatchObject({ cur: 50000, pm: 40000, pmDelta: 10000, pmDeltaPct: 25 })
  })
  it('za YTD nema prethodnog perioda', () => {
    expect(buildReport([line({})], [], CATS, { period: 'YTD', ref: '2026-12-12' }, today).periods.pm).toBeNull()
  })
})
