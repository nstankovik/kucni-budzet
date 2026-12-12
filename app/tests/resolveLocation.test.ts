import { describe, expect, it } from 'vitest'
import { resolveLocation } from '../src/rules/resolveLocation'
import type { ParsedTxn } from '../src/import-izvod/types'
import { cat, ctx } from './rulesCtx'

const tx = (o: Partial<ParsedTxn>): ParsedTxn => ({ rb: 1, date: '2026-02-02', para: -1000, paraRsd: -1000, kind: 'kartica', dedupeKey: 'aik:rsd:x', ...o })

describe('resolveLocation', () => {
  it('ne menja ručno postavljenu lokaciju', () => {
    expect(resolveLocation(tx({ counterparty: 'LIDL 170 VRANJE' }), ctx(), { manual: 1 })).toMatchObject({ location_id: 1, location_source: 'manual' })
  })

  it('primenjuje korisničko pravilo pre adrese', () => {
    const c = ctx(); c.rules.push({ id: 1, pattern: 'MESARA SLAVIJA', merchant: null, category_id: cat('Hrana i domaćinstvo'), location_id: 2, priority: 2, source: 'user' })
    expect(resolveLocation(tx({ counterparty: 'MESARA SLAVIJA VALJEVO' }), c)).toMatchObject({ location_id: 2, location_source: 'rule' })
  })

  it('uzima lokaciju povezanog računa (EPS)', () => {
    expect(resolveLocation(tx({ kind: 'nalog', counterparty: 'EPS AD Beograd' }), ctx(), { billLocation: 2 })).toMatchObject({ location_id: 2, location_source: 'bill' })
  })

  it('uzima fiksnu lokaciju primaoca', () => {
    expect(resolveLocation(tx({ kind: 'nalog', counterparty: 'JKP TOPLANAVALJEVO' }), ctx())).toMatchObject({ location_id: 1, location_source: 'payee' })
  })

  it('uzima lokaciju iz početnog pravila', () => {
    expect(resolveLocation(tx({ kind: 'nalog', counterparty: 'JKP "KOMRAD"' }), ctx())).toMatchObject({ location_id: 2, location_source: 'seed' })
  })

  it('prepoznaje grad iz adrese prodavca', () => {
    expect(resolveLocation(tx({ counterparty: 'LIDL 170 VRANJE, VRANJE, RS', card4: '6429' }), ctx())).toMatchObject({ location_id: 2, location_source: 'address' })
  })

  it('koristi podrazumevanu lokaciju kartice kad adrese nema', () => {
    expect(resolveLocation(tx({ counterparty: 'APPLE.COM/BILL', card4: '1682' }), ctx())).toMatchObject({ location_id: 2, location_source: 'card' })
  })

  it('stavlja nepovezan ček u Zajedničko', () => {
    expect(resolveLocation(tx({ kind: 'cek', description: 'Zaduženje partije po ceku: 1.' }), ctx())).toMatchObject({ location_id: 3, location_source: 'default' })
  })

  it('označava EPS bez računa za proveru lokacije', () => {
    expect(resolveLocation(tx({ kind: 'nalog', counterparty: 'EPS AD Beograd' }), ctx())).toEqual({ location_id: 3, location_source: 'default', needsReview: true })
  })
})
