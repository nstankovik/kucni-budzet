import { describe, expect, it } from 'vitest'
import { parseDevizni } from '../src/import-izvod/aikDevizni'
import { base, checkTotals } from '../src/import-izvod/reconcile'
import { devizni } from './fixtures/synthetic'

const otkup = { rb: 1, eur: '100.00', rsd: '11,760.13', val: '04-11-31', obr: '04-11-31', nalog: '1000000000000001/1',
  opis: '/EB 100000001 - otkup strane valute preko elektronskog kanala-Otkup 100.00 EUR po kursu 116.2018 za 11,620.18 RSD' }
const kartica = { rb: 2, eur: '0.99', rsd: '116.43', val: '13-11-31', obr: '16-11-31', nbs: 'Knjiženje transakcija po karticama',
  nalog: '140000000001/3', opis: '/APPLE.COM/BILL\\Hollyhill Estate\\CORK\\UNKNOWN IRLIRL-' }
const naknada = { ...kartica, rb: 3, eur: '0.01', rsd: '1.18', nbs: 'Knjiženje transakcijskih naknada po karticama', nalog: '140000000001/7' }

describe('parseDevizni', () => {
  it('čita otkup deviza kao konverziju sa protivvrednošću u dinarima', () => {
    const s = parseDevizni(devizni({ opening: '1,000.00', closing: '900.00', entries: [otkup] }))
    expect(s).toMatchObject({ kind: 'devizni', number: 10, currency: 'EUR', from: '2031-11-01', to: '2031-11-30', opening: 100000, closing: 90000 })
    expect(s.txns[0]).toMatchObject({ kind: 'konverzija', para: -10000, paraRsd: -1176013, date: '2031-11-04', nalog: '1000000000000001/1',
      dedupeKey: 'aik:eur:1000000000000001/1' })
  })

  it('čita kartično plaćanje u evrima sa prodavcem', () => {
    const s = parseDevizni(devizni({ opening: '1,000.00', closing: '999.01', entries: [kartica] }))
    expect(s.txns[0]).toMatchObject({ kind: 'kartica', para: -99, paraRsd: -11643, counterparty: 'APPLE.COM/BILL', processed: '2031-11-16' })
  })

  it('prepoznaje naknadu povezanu sa istim nalogom kao kartično plaćanje', () => {
    const s = parseDevizni(devizni({ opening: '1,000.00', closing: '999.00', entries: [kartica, naknada] }))
    expect(s.txns[1]).toMatchObject({ kind: 'naknada', para: -1 })
    expect(s.txns[1].nalog?.split('/')[0]).toBe(s.txns[0].nalog?.split('/')[0])
  })

  it('čita priliv u koloni Potražuje kao pozitivan iznos', () => {
    const s = parseDevizni(devizni({ opening: '1,000.00', closing: '1,050.00', entries: [{ ...otkup, side: 'P', eur: '50.00', rsd: '5,880.00', opis: '/PRILIV IZ INOSTRANSTVA' }] }))
    expect(s.txns[0].para).toBe(5000)
    expect(s.txns[0].paraRsd).toBe(588000)
  })

  it('prolazi proveru zbira za ispravan izvod', () => {
    const s = parseDevizni(devizni({ opening: '6,217.24', closing: '6,216.24', entries: [kartica, naknada] }))
    expect(checkTotals(s)).toEqual({ ok: true, diff: 0 })
  })
})

describe('base', () => {
  it('daje isti osnovni broj za dinarsku i deviznu stranu konverzije', () => {
    expect(base('aik:rsd:1002263088264427-4')).toBe(base('aik:eur:1002263088264427/1'))
  })
})

describe('parseDevizni — zamena valuta preko e-bankinga', () => {
  it('„kupoprodaja efektive“ je konverzija', () => {
    const e = { ...otkup, opis: '/EB 31160890 - kupoprodaja efektive preko WEB-a-Prodaja 3,400.00 EUR po kursu 117.06' }
    const s = parseDevizni(devizni({ opening: '1,000.00', closing: '900.00', entries: [e] }))
    expect(s.txns[0].kind).toBe('konverzija')
  })
})
