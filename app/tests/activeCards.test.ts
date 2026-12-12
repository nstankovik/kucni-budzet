import { describe, expect, it } from 'vitest'
import { activeCards } from '../src/dashboard/activeCards'

const card = (id: number) => ({ id, last4: String(1000 + id), brand: 'Kartica', holder_name: 'X', default_location_id: null })
const line = (card_id: number | null, day: string, amount: number) => ({ day, amount, card_id, location_id: 1, category_id: 1, kind: 'kartica' })

describe('activeCards', () => {
  const cards = [card(1), card(2), card(3)]
  const lines = [line(1, '2026-03-01', -500), line(2, '2025-05-01', -700), line(3, '2026-02-01', -100), line(3, '2026-02-02', 100)]

  it('ostavlja samo kartice sa potrošnjom u izabranoj godini', () => {
    expect(activeCards(cards, lines, 2026).map((c) => c.id)).toEqual([1])
    expect(activeCards(cards, lines, 2025).map((c) => c.id)).toEqual([2])
  })

  it('zadržava izabranu karticu i kad u toj godini nema potrošnje', () => {
    expect(activeCards(cards, lines, 2026, 2).map((c) => c.id)).toEqual([1, 2])
  })
})
