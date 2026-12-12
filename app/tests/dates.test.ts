import { describe, expect, it } from 'vitest'
import { period, samePeriodPY } from '../src/lib/dates'

const d = (s: string) => new Date(`${s}T12:00:00`)
const iso = (p: { from: Date; to: Date }) => [p.from, p.to].map((x) => x.toLocaleDateString('sv-SE'))

describe('period', () => {
  it('vraća MTD od prvog do danas', () => {
    expect(iso(period('MTD', d('2026-12-12'), d('2026-12-12')))).toEqual(['2026-12-01', '2026-12-12'])
  })

  it('vraća QTD od početka kvartala do danas', () => {
    expect(iso(period('QTD', d('2026-12-12'), d('2026-12-12')))).toEqual(['2026-10-01', '2026-12-12'])
  })

  it('vraća YTD od 1. januara do danas', () => {
    expect(iso(period('YTD', d('2026-12-12'), d('2026-12-12')))).toEqual(['2026-01-01', '2026-12-12'])
  })

  it('vraća ceo mesec za završen mesec', () => {
    expect(iso(period('MTD', d('2026-11-15'), d('2026-12-12')))).toEqual(['2026-11-01', '2026-11-30'])
  })
})

describe('samePeriodPY', () => {
  it('vraća iste dane prošle godine', () => {
    expect(iso(samePeriodPY({ from: d('2026-12-01'), to: d('2026-12-12') }))).toEqual(['2025-12-01', '2025-12-12'])
  })

  it('pretvara 29. februar u 28. februar', () => {
    expect(iso(samePeriodPY({ from: d('2028-01-01'), to: d('2028-02-29') }))).toEqual(['2027-01-01', '2027-02-28'])
  })
})
