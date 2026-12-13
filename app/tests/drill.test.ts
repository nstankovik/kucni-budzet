import { describe, expect, it } from 'vitest'
import { drillHref } from '../src/dashboard/drill'

const p = { from: new Date(2026, 0, 1), to: new Date(2026, 11, 13) }

describe('drillHref', () => {
  it('vodi na transakcije kategorije za period, uz filtere lokacije i kartice', () => {
    expect(drillHref({ category: 14, period: p, filters: { location: 2, card: 5 } }))
      .toBe('/transakcije?od=2026-01-01&do=2026-12-13&kategorija=14&lokacija=2&kartica=5')
  })
  it('za grupu šalje vrstu troška', () => {
    expect(drillHref({ group: 'opex_varijabilni', period: p, filters: {} })).toBe('/transakcije?od=2026-01-01&do=2026-12-13&grupa=opex_varijabilni')
  })
  it('način plaćanja prenosi, osim „gotovina“ koja je grupa', () => {
    expect(drillHref({ period: p, filters: { kind: 'kartica' } })).toBe('/transakcije?od=2026-01-01&do=2026-12-13&nacin=kartica')
    expect(drillHref({ period: p, filters: { kind: 'gotovina' } })).toBe('/transakcije?od=2026-01-01&do=2026-12-13&grupa=gotovina')
  })
})
