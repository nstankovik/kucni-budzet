import { describe, expect, it } from 'vitest'
import { splitByPercent, splitError } from '../src/transactions/splits'

describe('splitByPercent', () => {
  it('daje ostatak prvoj lokaciji da zbir bude tačan', () => {
    expect(splitByPercent(-10001, [{ location_id: 1, pct: 50 }, { location_id: 2, pct: 50 }]))
      .toEqual([{ location_id: 1, para: -5001 }, { location_id: 2, para: -5000 }])
  })

  it('deli na tri dela bez gubitka pare', () => {
    const parts = splitByPercent(-100000, [{ location_id: 1, pct: 33.33 }, { location_id: 2, pct: 33.33 }, { location_id: 3, pct: 33.34 }])
    expect(parts.reduce((s, p) => s + p.para, 0)).toBe(-100000)
  })
})

describe('splitError', () => {
  it('vraća grešku kada zbir podela nije jednak iznosu', () => {
    expect(splitError(-600000, [-100000, -100000])).toMatch(/Zbir podele/)
  })

  it('ne vraća grešku za tačan zbir', () => {
    expect(splitError(-600000, [-300000, -300000])).toBeNull()
  })

  it('vraća grešku za procente koji ne daju 100', () => {
    expect(splitError(-600000, [-300000, -300000], [60, 50])).toMatch(/100 %/)
  })
})
