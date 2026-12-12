import { describe, expect, it } from 'vitest'
import { cardError, unknownCards } from '../src/cards/cardRules'

describe('cardError', () => {
  it.each([['12a4', 'Unesite poslednje 4 cifre kartice.'], ['123', 'Unesite poslednje 4 cifre kartice.'], ['1234', null]])('%s', (v, e) => {
    expect(cardError(v, ['6429'])).toBe(e)
  })
  it('javlja da kartica već postoji', () => {
    expect(cardError('6429', ['6429'])).toBe('Kartica …6429 već postoji.')
  })
})

describe('unknownCards', () => {
  it('broji stavke po kartici koje nema u bazi', () => {
    const rows = [{ t: { card4: '1111' }, card_id: null }, { t: { card4: '1111' }, card_id: null }, { t: { card4: '6429' }, card_id: 3 }, { t: {}, card_id: null }]
    expect(unknownCards(rows)).toEqual([{ last4: '1111', count: 2 }])
  })
})
