import { describe, expect, it } from 'vitest'
import { findMatches, type MatchCtx } from '../src/rules/matchExisting'
import type { ParsedTxn } from '../src/import-izvod/types'

const tx = (o: Partial<ParsedTxn>): ParsedTxn => ({ rb: 1, date: '2026-02-05', para: -300000, paraRsd: -300000, kind: 'kartica', dedupeKey: 'aik:rsd:x', ...o })
const empty = (): MatchCtx => ({ cheques: [], manual: [], bills: [], counterparts: [] })
const STRUJA = 8

describe('findMatches', () => {
  it('spaja ček po broju bez obzira na datum', () => {
    const ctx = { ...empty(), cheques: [{ id: 5, number: '49996093' }] }
    expect(findMatches(tx({ kind: 'cek', date: '2026-06-30', chequeNumber: '49996093' }), {}, ctx)).toEqual({ kind: 'match', target: { type: 'cheque', id: 5 } })
  })

  it('spaja dve strane konverzije po osnovnom broju naloga', () => {
    const ctx = { ...empty(), counterparts: [{ id: 77, dedupeKey: 'aik:eur:1002263088264427/1' }] }
    expect(findMatches(tx({ kind: 'konverzija', para: 1162018, dedupeKey: 'aik:rsd:1002263088264427-4' }), {}, ctx))
      .toEqual({ kind: 'match', target: { type: 'pair', id: 77 } })
  })

  it('spaja kartični trošak unet unapred u roku od 3 dana', () => {
    const ctx = { ...empty(), manual: [{ id: 9, para: -300000, card4: '1682', date: '2026-02-03' }] }
    expect(findMatches(tx({ card4: '1682', date: '2026-02-05' }), {}, ctx)).toEqual({ kind: 'match', target: { type: 'manual', id: 9 } })
  })

  it('ne spaja ručnu stavku izvan prozora od 3 dana', () => {
    const ctx = { ...empty(), manual: [{ id: 9, para: -300000, card4: '1682', date: '2026-02-03' }] }
    expect(findMatches(tx({ card4: '1682', date: '2026-02-08' }), {}, ctx)).toEqual({ kind: 'none' })
  })

  it('ne spaja ručnu stavku druge kartice', () => {
    const ctx = { ...empty(), manual: [{ id: 9, para: -300000, card4: '1682', date: '2026-02-03' }] }
    expect(findMatches(tx({ card4: '6429', date: '2026-02-04' }), {}, ctx)).toEqual({ kind: 'none' })
  })

  it('spaja račun sa zaokruženim iznosom', () => {
    const ctx = { ...empty(), bills: [{ id: 3, payee_id: null, category_id: STRUJA, location_id: 1, period: '2026-03-01', paid_on: '2026-03-13', para: 353800 }] }
    expect(findMatches(tx({ kind: 'nalog', date: '2026-03-13', para: -353826, paraRsd: -353826 }), { categoryId: STRUJA }, ctx))
      .toEqual({ kind: 'match', target: { type: 'bill', id: 3, location_id: 1, category_id: STRUJA } })
  })

  it('ne spaja račun izvan tolerancije od 1 dinara', () => {
    const ctx = { ...empty(), bills: [{ id: 3, payee_id: null, category_id: STRUJA, location_id: 1, period: '2026-03-01', paid_on: '2026-03-13', para: 353800 }] }
    expect(findMatches(tx({ kind: 'nalog', date: '2026-03-13', para: -354000, paraRsd: -354000 }), { categoryId: STRUJA }, ctx)).toEqual({ kind: 'none' })
  })

  it('ne spaja automatski kad postoje dva kandidata', () => {
    const bill = { payee_id: null, category_id: STRUJA, period: '2026-04-01', paid_on: '2026-04-18', para: 310900 }
    const ctx = { ...empty(), bills: [{ id: 1, location_id: 1, ...bill }, { id: 2, location_id: 2, ...bill }] }
    const r = findMatches(tx({ kind: 'nalog', date: '2026-04-18', para: -310922, paraRsd: -310922 }), { categoryId: STRUJA }, ctx)
    expect(r.kind).toBe('ambiguous')
    if (r.kind === 'ambiguous') expect(r.candidates.map((c) => c.id)).toEqual([1, 2])
  })

  it('ne nudi već povezan račun', () => {
    const ctx = { ...empty(), bills: [{ id: 3, payee_id: null, category_id: STRUJA, location_id: 1, period: '2026-03-01', paid_on: '2026-03-13', para: 353800, linked: true }] }
    expect(findMatches(tx({ kind: 'nalog', date: '2026-03-13', para: -353826, paraRsd: -353826 }), { categoryId: STRUJA }, ctx)).toEqual({ kind: 'none' })
  })
})

describe('findMatches po pozivu na broj', () => {
  const bill = { id: 4, payee_id: null, category_id: 99, location_id: 2, period: '2026-03-01', paid_on: null, para: 681882, ref: '1000169926249788673' }
  it('spaja račun čija se referenca nalazi u opisu uplate, i kad kategorija nije prepoznata', () => {
    const ctx = { ...empty(), bills: [bill] }
    expect(findMatches(tx({ kind: 'nalog', date: '2026-04-20', paraRsd: -681882, description: 'Promet robe i usluga. Referenca 1000169926249788673' }), {}, ctx))
      .toEqual({ kind: 'match', target: { type: 'bill', id: 4, location_id: 2, category_id: 99 } })
  })
  it('ne spaja po referenci kada se iznos razlikuje', () => {
    const ctx = { ...empty(), bills: [bill] }
    expect(findMatches(tx({ kind: 'nalog', date: '2026-03-20', paraRsd: -700000, description: 'Referenca 1000169926249788673' }), {}, ctx)).toEqual({ kind: 'none' })
  })
})
