import { describe, expect, it } from 'vitest'
import { possibleDuplicates } from '../src/transactions/duplicates'

const m = { para: -250000, date: '2027-01-02', card_id: 7 }
const t = (o: Partial<{ id: number; para: number; date: string; card_id: number | null }>) => ({ id: 1, para: -250000, date: '2027-01-03', card_id: 7, ...o })

describe('possibleDuplicates', () => {
  it('isti iznos, ista kartica, do 3 dana: siguran duplikat', () => {
    expect(possibleDuplicates(m, [t({})])).toEqual({ exact: [t({})], near: [] })
  })
  it('sličan iznos (napojnica, evri) ili do 7 dana: verovatan duplikat', () => {
    const r = possibleDuplicates(m, [t({ id: 2, para: -265000 }), t({ id: 3, date: '2027-01-08' })])
    expect(r.exact).toEqual([])
    expect(r.near.map((x) => x.id)).toEqual([3, 2])
  })
  it('druga kartica ili mnogo drugačiji iznos nije duplikat', () => {
    expect(possibleDuplicates(m, [t({ card_id: 8 }), t({ para: -500000 }), t({ date: '2027-01-20' })])).toEqual({ exact: [], near: [] })
  })
  it('najbliži kandidati su prvi', () => {
    const r = possibleDuplicates(m, [t({ id: 5, para: -270000 }), t({ id: 6, para: -255000 })])
    expect(r.near.map((x) => x.id)).toEqual([6, 5])
  })
})
