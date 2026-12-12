import { describe, expect, it } from 'vitest'
import { balanceAt, dailyBalances, type StatementInfo, type BookedLine } from '../src/dashboard/balance'

const st = (o: Partial<StatementInfo>): StatementInfo => ({ id: 1, account_id: 1, number: 1, from: '2026-01-01', to: '2026-01-31', opening: 100000, closing: 70000, ...o })
const ln = (statement_id: number, day: string, para: number): BookedLine => ({ statement_id, day, para })

const S = [st({}), st({ id: 2, number: 2, from: '2026-02-01', to: '2026-02-28', opening: 70000, closing: 95000 })]
const L = [ln(1, '2026-01-05', -10000), ln(1, '2026-01-20', -20000), ln(2, '2026-02-10', 30000), ln(2, '2026-02-15', -5000)]

describe('balanceAt', () => {
  it('računa stanje na kraju dana unutar izvoda', () => {
    expect(balanceAt(S, L, 1, '2026-01-05')).toMatchObject({ para: 90000, status: 'izvod', statementNumber: 1 })
    expect(balanceAt(S, L, 1, '2026-01-04')).toMatchObject({ para: 100000, status: 'izvod' })
    expect(balanceAt(S, L, 1, '2026-02-12')).toMatchObject({ para: 100000, status: 'izvod', statementNumber: 2 })
  })
  it('posle poslednjeg izvoda daje poslednje poznato stanje', () => {
    expect(balanceAt(S, L, 1, '2026-03-20')).toMatchObject({ para: 95000, status: 'posle', asOf: '2026-02-28' })
  })
  it('pre prvog izvoda stanje nije poznato', () => {
    expect(balanceAt(S, L, 1, '2025-12-31')).toMatchObject({ para: null, status: 'pre' })
  })
  it('između dva izvoda (praznina) uzima zatvaranje prethodnog', () => {
    const gap = [st({}), st({ id: 3, number: 3, from: '2026-03-01', to: '2026-03-31', opening: 70000, closing: 70000 })]
    expect(balanceAt(gap, [ln(1, '2026-01-05', -10000), ln(1, '2026-01-20', -20000)], 1, '2026-02-15')).toMatchObject({ para: 70000, status: 'posle' })
  })
  it('upozorava kad izvod nije potpuno uvezen', () => {
    expect(balanceAt(S, L.slice(1), 1, '2026-01-25')).toMatchObject({ status: 'nepotpun', diff: -10000 })
  })
  it('gleda samo izabrani račun', () => {
    expect(balanceAt([...S, st({ id: 9, account_id: 2, opening: 500, closing: 500 })], L, 2, '2026-01-10')).toMatchObject({ para: 500 })
  })
})

describe('dailyBalances', () => {
  it('daje stanje za svaki dan perioda, bez dana pre prvog izvoda', () => {
    const d = dailyBalances(S, L, 1, '2025-12-31', '2026-01-06')
    expect(d.map((x) => [x.day, x.para])).toEqual([['2026-01-01', 100000], ['2026-01-02', 100000], ['2026-01-03', 100000], ['2026-01-04', 100000], ['2026-01-05', 90000], ['2026-01-06', 90000]])
  })
})

import { rateAt } from '../src/dashboard/balance'
describe('rateAt', () => {
  it('uzima kurs poslednje devizne stavke do tog dana', () => {
    const lines = [{ statement_id: 9, day: '2026-01-05', para: 10000, rsd: 1171000 }, { statement_id: 9, day: '2026-02-05', para: -5000, rsd: -586500 }]
    expect(rateAt(lines, [9], '2026-01-31')).toBeCloseTo(117.1)
    expect(rateAt(lines, [9], '2026-03-01')).toBeCloseTo(117.3)
    expect(rateAt(lines, [9], '2025-12-01')).toBeNull()
  })
})
