import { describe, expect, it } from 'vitest'
import { activeCards } from '../src/dashboard/activeCards'

const card = (id: number) => ({ id, last4: String(1000 + id), brand: 'Kartica', holder_name: 'X', default_location_id: null })
const line = (card_id: number | null, day: string, amount: number) => ({ day, amount, card_id, location_id: 1, category_id: 1, kind: 'kartica' })
const range = (a: string, b: string) => ({ from: new Date(`${a}T12:00:00`), to: new Date(`${b}T12:00:00`) })

describe('activeCards', () => {
  const cards = [card(1), card(2), card(3)]
  const lines = [line(1, '2026-03-01', -500), line(2, '2026-01-15', -700), line(3, '2026-03-02', -100), line(3, '2026-03-03', 100)]

  it('ostavlja samo kartice sa potrošnjom u izabranom periodu', () => {
    expect(activeCards(cards, lines, range('2026-03-01', '2026-03-31')).map((c) => c.id)).toEqual([1])
    expect(activeCards(cards, lines, range('2026-01-01', '2026-12-31')).map((c) => c.id)).toEqual([1, 2])
  })

  it('zadržava izabranu karticu i kad u periodu nema potrošnje', () => {
    expect(activeCards(cards, lines, range('2026-03-01', '2026-03-31'), 2).map((c) => c.id)).toEqual([1, 2])
  })
})
