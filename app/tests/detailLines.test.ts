import { describe, expect, it } from 'vitest'
import { detailLines } from '../src/dashboard/detailLines'

const kindOf = (id: number | null) => (id === 1 ? 'opex_varijabilni' : id === 2 ? 'opex_varijabilni' : id === 9 ? 'prihod' : 'ostalo')
const l = (day: string, amount: number, category_id: number | null) => ({ day, amount, category_id, location_id: 1, card_id: null, kind: 'kartica' })
const P = { from: new Date(2026, 0, 1), to: new Date(2026, 0, 31) }

describe('detailLines', () => {
  const expense = [l('2026-01-05', -100, 1), l('2026-01-20', -300, 2), l('2026-02-01', -999, 1), l('2026-01-10', -50, null)]
  const income = [l('2026-01-31', 5000, 9)]

  it('kategorija: stavke u periodu, najnovije prve, zbir kao trošak', () => {
    const d = detailLines({ expense, income }, { category: 1 }, P, kindOf)
    expect(d.lines.map((x) => x.day)).toEqual(['2026-01-05'])
    expect(d.total).toBe(100)
  })
  it('grupa obuhvata sve kategorije te vrste', () => {
    expect(detailLines({ expense, income }, { group: 'opex_varijabilni' }, P, kindOf)).toMatchObject({ total: 400 })
    expect(detailLines({ expense, income }, { group: 'ostalo' }, P, kindOf).total).toBe(50)
  })
  it('prihodi se sabiraju kao pozitivni', () => {
    expect(detailLines({ expense, income }, { group: 'prihod' }, P, kindOf)).toMatchObject({ total: 5000 })
  })
})
