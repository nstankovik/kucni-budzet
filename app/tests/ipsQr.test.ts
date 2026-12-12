import { describe, expect, it } from 'vitest'
import { accountDigits, formatAccount, parseIpsQr } from '../src/bills/ipsQr'

const SAMPLE = 'K:PR|V:01|C:1|R:845000000040484987|N:JKP Vodovod Primer\r\nUlica 1, Grad|I:RSD3596,13|SF:189|S:Racun za vodu 11/2031|RO:97163220000111111111000'

describe('parseIpsQr', () => {
  it('čita račun primaoca, naziv, iznos, svrhu i poziv na broj', () => {
    expect(parseIpsQr(SAMPLE)).toEqual({
      account: '845000000040484987', name: 'JKP Vodovod Primer', address: 'Ulica 1, Grad',
      para: 359613, currency: 'RSD', paymentCode: '189', purpose: 'Racun za vodu 11/2031', model: '97', reference: '163220000111111111000',
    })
  })

  it('prihvata iznos bez decimala i poziv na broj bez modela', () => {
    const r = parseIpsQr('K:PR|V:01|C:1|R:160000000012345678|N:Primalac|I:RSD1500,|SF:221|S:Uplata|RO:1234')
    expect(r).toMatchObject({ para: 150000, model: null, reference: '1234' })
  })

  it('prepoznaje model 00 i nedostajući iznos', () => {
    expect(parseIpsQr('K:PR|V:01|C:1|R:160000000012345678|N:X|SF:221|RO:00123-45')).toMatchObject({ para: null, model: '00', reference: '123-45' })
  })

  it('vraća null za kod koji nije NBS IPS nalog', () => {
    expect(parseIpsQr('https://example.com')).toBeNull()
    expect(parseIpsQr('K:PT|V:01|C:1|R:160000000012345678|N:X')).toBeNull()
  })
})

describe('accountDigits / formatAccount', () => {
  it('svodi zapis sa crticama na 18 cifara', () => {
    expect(accountDigits('160-12345678-90')).toBe('160000000012345678'.slice(0, 3) + '0000012345678' + '90')
    expect(accountDigits('845000000040484987')).toBe('845000000040484987')
  })
  it('prikazuje broj računa sa crticama', () => {
    expect(formatAccount('845000000040484987')).toBe('845-0000000404849-87')
  })
})

import { monthFromText } from '../src/bills/ipsQr'
describe('monthFromText', () => {
  it.each([['Racun za vodu 11/2031', '2031-11'], ['struja 03.2030', '2030-03'], ['za 7/31', '2031-07'], ['Uplata', null], ['broj 1234/5678', null]])('%s → %s', (s, m) => {
    expect(monthFromText(s)).toBe(m)
  })
})
