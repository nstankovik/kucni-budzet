import { describe, expect, it } from 'vitest'
import { normalizeAmount, normalizeDate, normalizeMonth } from '../src/import-excel/normalize'

describe('normalizeAmount', () => {
  it.each<[unknown, unknown]>([
    [3000, { para: 300000, currency: 'RSD' }],
    [4149.02, { para: 414902, currency: 'RSD' }],
    ['3.204,04 ', { para: 320404, currency: 'RSD' }],
    ['964+565', { para: 152900, currency: 'RSD', note: 'zbir' }],
    ['400Eur', { para: 40000, currency: 'EUR' }],
    ['3740.95', { para: 374095, currency: 'RSD' }],
    [-1291, { para: -129100, currency: 'RSD' }],
  ])('%j', (input, out) => {
    expect(normalizeAmount(input)).toEqual(out)
  })

  it.each([['NA'], [null], [undefined], [''], ['  ']])('vraća null za %j', (v) => {
    expect(normalizeAmount(v)).toBeNull()
  })
})

describe('normalizeDate', () => {
  it.each<[unknown, string]>([
    ['10.8.24.', '2024-08-10'], ['19.5.2024.', '2024-05-19'], ['15.09.2025.', '2025-09-15'], ['10.08.24.', '2024-08-10'],
    [new Date(2024, 0, 13), '2024-01-13'], ['17.4.2024.', '2024-04-17'],
  ])('%j → %s', (input, iso) => {
    expect(normalizeDate(input)).toBe(iso)
  })

  it('vraća null za prazno', () => {
    expect(normalizeDate(null)).toBeNull()
  })
})

describe('normalizeMonth', () => {
  it.each([['Januar', 1], ['März', 3], ['Mai', 5], ['Juni', 6], ['Juli', 7], ['Oktober', 10], ['Oktobar', 10], ['Novembar', 11], ['Dezember', 12], ['Decembar', 12], ['Avgust', 8], ['August', 8]])(
    '%s → %i', (name, m) => { expect(normalizeMonth(name)).toBe(m) })

  it('vraća null za nepoznat naziv', () => {
    expect(normalizeMonth('Mesec')).toBeNull()
  })
})
