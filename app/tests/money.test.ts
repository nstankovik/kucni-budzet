import { describe, expect, it } from 'vitest'
import { formatRSD, parseAmount } from '../src/lib/money'

describe('parseAmount', () => {
  it.each<[string | number, number]>([
    [4149.02, 414902],
    ['3.204,04 ', 320404],
    ['2.321,58', 232158],
    ['3740.95', 374095],
    ['-1,000.00', -100000],
    ['11,620.18', 1162018],
    [10194, 1019400],
    ['0,99', 99],
  ])('pretvara %j u %i para', (input, para) => {
    expect(parseAmount(input).para).toBe(para)
  })

  it('sabira zapis sa plusom i označava ga kao zbir', () => {
    expect(parseAmount('964+565')).toEqual({ para: 152900, note: 'zbir' })
  })

  it('baca grešku sa ulaznom vrednošću za neispravan zapis', () => {
    expect(() => parseAmount('abc')).toThrow(/abc/)
  })
})

describe('formatRSD', () => {
  it('formatira pare sa tačkom za hiljade i zarezom za decimale', () => {
    expect(formatRSD(-123456789)).toBe('-1.234.567,89')
  })

  it('formatira nulu i male iznose', () => {
    expect(formatRSD(0)).toBe('0,00')
    expect(formatRSD(5)).toBe('0,05')
  })
})
