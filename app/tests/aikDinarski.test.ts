import { describe, expect, it } from 'vitest'
import { parseDinarski } from '../src/import-izvod/aikDinarski'
import { checkTotals } from '../src/import-izvod/reconcile'
import { dinarski } from './fixtures/synthetic'

const base = { opening: '10,000.00' }

describe('parseDinarski', () => {
  it('čita kartičnu stavku sa karticom, prodavcem i ključem bez broja računa', () => {
    const s = parseDinarski(dinarski({ ...base, closing: '9,415.00', entries: [
      { rb: 1, date: '02.02.31', label: 'Kartica : 548100******6429', amount: '585.00', balance: '9,415.00', lines: ['PRIMER MARKET\\Grad\\11000 SRB'], rekl: '111222333-3' },
    ] }))
    expect(s).toMatchObject({ kind: 'dinarski', number: 2, from: '2031-02-01', to: '2031-02-28', currency: 'RSD', opening: 1000000, closing: 941500 })
    expect(s.txns[0]).toMatchObject({ rb: 1, date: '2031-02-02', para: -58500, paraRsd: -58500, kind: 'kartica', card4: '6429',
      counterparty: 'PRIMER MARKET\\Grad\\11000 SRB', dedupeKey: 'aik:rsd:111222333-3', processed: '2031-02-02' })
  })

  it('čita nalog sa primaocem i svrhom', () => {
    const s = parseDinarski(dinarski({ ...base, closing: '6,033.35', entries: [
      { rb: 1, date: '14.02.31', label: 'Nalog: 5290000000000001', amount: '3,966.65', balance: '6,033.35',
        lines: ['EPS AD Beograd', 'Promet robe i usluga – finalna potrošnja. Referenca 1000000000000000001'], rekl: '1290000000000001-3' },
    ] }))
    expect(s.txns[0]).toMatchObject({ kind: 'nalog', nalog: '5290000000000001', counterparty: 'EPS AD Beograd',
      description: 'Promet robe i usluga – finalna potrošnja. Referenca 1000000000000000001', para: -396665 })
  })

  it('prepoznaje broj čeka', () => {
    const s = parseDinarski(dinarski({ ...base, closing: '5,000.00', entries: [
      { rb: 1, date: '12.02.31', label: 'Ček: 11112222', amount: '5,000.00', balance: '5,000.00', lines: ['Zaduženje partije po ceku: 11112222.'], rekl: '128400000000-80' },
    ] }))
    expect(s.txns[0]).toMatchObject({ kind: 'cek', chequeNumber: '11112222', para: -500000 })
  })

  it('vodi negativno zaduženje (cashback) kao priliv', () => {
    const s = parseDinarski(dinarski({ ...base, closing: '11,000.00', entries: [
      { rb: 1, date: '25.02.31', label: 'Kartica : 548100******6429', amount: '-1,000.00', balance: '11,000.00', lines: ['AikBank Cashback\\Mastercard\\Cashback'], rekl: '152226305890-2' },
    ] }))
    expect(s.txns[0].para).toBe(100000)
  })

  it('vodi uplatu (rast stanja) kao pozitivan iznos', () => {
    const s = parseDinarski(dinarski({ ...base, closing: '343,562.24', entries: [
      { rb: 1, date: '06.02.31', label: 'Nalog: 5267000000000001', amount: '333,562.24', amountX: 325, balance: '343,562.24',
        lines: ['ZA PRIMER DOO, BANKA AD', 'PRIMER DOO UPLATE'], rekl: '1267000000000001-6' },
    ] }))
    expect(s.txns[0].para).toBe(33356224)
  })

  it('čita listu nerealizovanih čekova', () => {
    const s = parseDinarski(dinarski({ ...base, closing: '10,000.00', entries: [], cheques: [['15.12.30', '11110001'], ['15.12.30', '11110002'], ['03.07.30', '11110003']] }))
    expect(s.outstandingCheques).toEqual([
      { issuedOn: '2030-12-15', number: '11110001' }, { issuedOn: '2030-12-15', number: '11110002' }, { issuedOn: '2030-07-03', number: '11110003' },
    ])
  })

  it('baca grešku sa rednim brojem kada iznos ne odgovara promeni stanja', () => {
    expect(() => parseDinarski(dinarski({ ...base, closing: '9,000.00', entries: [
      { rb: 7, date: '02.02.31', label: 'Kartica : 548100******6429', amount: '585.00', balance: '9,000.00', lines: ['X'], rekl: '1-1' },
    ] }))).toThrow(/stavka 7/)
  })
})

describe('checkTotals', () => {
  it('prijavljuje razliku kada novo stanje ne odgovara prometu', () => {
    const s = parseDinarski(dinarski({ ...base, closing: '9,415.00', entries: [
      { rb: 1, date: '02.02.31', label: 'Kartica : 548100******6429', amount: '585.00', balance: '9,415.00', lines: ['X'], rekl: '1-1' },
    ] }))
    expect(checkTotals(s)).toEqual({ ok: true, diff: 0 })
    expect(checkTotals({ ...s, closing: 950000 })).toEqual({ ok: false, diff: 8500 })
  })
})

describe('parseDinarski — maskirana kartica', () => {
  it('oznaka bez cifara (****) ostaje kartična stavka, ali bez broja kartice', () => {
    const s = parseDinarski(dinarski({ ...base, closing: '9,415.00', entries: [
      { rb: 1, date: '02.02.31', label: 'Kartica : ****', amount: '585.00', balance: '9,415.00', lines: ['PRIMER MARKET'], rekl: '9-9' },
    ] }))
    expect(s.txns[0].kind).toBe('kartica')
    expect(s.txns[0].card4).toBeUndefined()
  })
})

describe('parseDinarski — zamena valuta preko e-bankinga', () => {
  it('„kupoprodaja efektive“ je konverzija, ne prihod', () => {
    const s = parseDinarski(dinarski({ ...base, closing: '16,983.65', entries: [
      { rb: 1, date: '27.02.31', label: 'Prenos: 1357250588420073', amount: '-6,983.65', balance: '16,983.65',
        lines: ['EB 31419938 - kupoprodaja efektive preko WEB-a Prodaja 6,983.65 RSD po kursu 116.39'], rekl: '1357250588420073-11' },
    ] }))
    expect(s.txns[0].kind).toBe('konverzija')
  })
})
