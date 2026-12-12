import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { categorize } from '../src/rules/categorize'
import { SEED_RULES } from '../src/rules/seedRules'
import type { ParsedTxn } from '../src/import-izvod/types'
import { cat, ctx, hasLocalRules, localRules } from './rulesCtx'

const tx = (o: Partial<ParsedTxn>): ParsedTxn => ({ rb: 1, date: '2026-02-02', para: -1000, paraRsd: -1000, kind: 'kartica', dedupeKey: 'aik:rsd:x', ...o })

describe('categorize', () => {
  it('prepoznaje platu po pravilu poslodavca kao prihod', () => {
    const c = ctx(); c.rules.push({ id: 1, pattern: 'ZA PRIMER DOO', merchant: 'Primer (plata)', category_id: cat('Plata'), location_id: null, priority: 5, source: 'seed' })
    expect(categorize(tx({ kind: 'nalog', para: 33356224, paraRsd: 33356224, counterparty: 'ZA PRIMER DOO, BANKA AD' }), c))
      .toMatchObject({ category_id: cat('Plata'), class: 'income', category_source: 'seed' })
  })

  it('vodi konverziju deviza kao interni prenos', () => {
    expect(categorize(tx({ kind: 'konverzija', para: 1162018, description: 'EB 1 - otkup strane valute preko elektronskog kanala' }), ctx()))
      .toMatchObject({ category_id: cat('Interni prenos'), class: 'internal' })
  })

  it('prepoznaje bankomat po lokalnom pravilu', () => {
    const c = ctx(); c.rules.push({ id: 1, pattern: 'GLAVNA 1\\s+VALJEVO', merchant: 'Bankomat', category_id: cat('Gotovina (bankomat)'), location_id: 1, priority: 5, source: 'seed' })
    expect(categorize(tx({ counterparty: 'GLAVNA 1            VALJEVO       RSRS' }), c)).toMatchObject({ category_id: cat('Gotovina (bankomat)'), class: 'expense' })
  })

  it('stavlja nepoznatog prodavca u Za razvrstavanje', () => {
    expect(categorize(tx({ counterparty: 'NEPOZNATI PRODAVAC XYZ' }), ctx())).toMatchObject({ category_id: cat('Za razvrstavanje'), class: 'expense', category_source: 'default' })
  })

  it('daje čist naziv prodavca iz pravila', () => {
    expect(categorize(tx({ counterparty: 'LIDL 152 VALJEVO\\POP LUKINA 45\\VALJEVO\\14000 SRBSRB' }), ctx()).merchant).toBe('Lidl')
  })

  it('čisti naziv prodavca bez pravila', () => {
    expect(categorize(tx({ counterparty: 'NEW YORKER 43016, Valjevo, RS' }), ctx()).merchant).toBe('NEW YORKER')
  })

  it('poštuje ručno postavljenu kategoriju', () => {
    expect(categorize(tx({ counterparty: 'LIDL 1' }), ctx(), { manualCategory: cat('Deca i obrazovanje') }))
      .toMatchObject({ category_id: cat('Deca i obrazovanje'), category_source: 'manual' })
  })
})

describe('početna pravila', () => {
  it('su ista kao u migraciji 0005', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/0005_seed.sql', import.meta.url), 'utf8').split('insert into rules')[1]
    const patterns = [...sql.matchAll(/\('((?:[^']|'')+)',\s*(?:'(?:[^']|'')*'|null),\s*'[^']+',/g)].map((m) => m[1].replace(/''/g, "'"))
    expect(SEED_RULES.map((r) => r.pattern)).toEqual(patterns)
  })
})

const GOLDEN = new URL('../../data/golden/', import.meta.url).pathname
describe.skipIf(!existsSync(GOLDEN) || !hasLocalRules())('pokrivenost na pravim izvodima', () => {
  it('razvrstava najmanje 95 % iznosa rashoda', () => {
    const c = ctx(); c.rules.push(...localRules())
    let total = 0, known = 0
    for (const f of readdirSync(GOLDEN)) {
      const g = JSON.parse(readFileSync(GOLDEN + f, 'utf8'))
      if (g.kind !== 'dinarski') continue
      for (const t of g.txns as ParsedTxn[]) {
        const r = categorize(t, c)
        if (r.class !== 'expense') continue
        total += -t.paraRsd
        if (r.category_id !== cat('Za razvrstavanje')) known += -t.paraRsd
      }
    }
    expect(known / total).toBeGreaterThanOrEqual(0.95)
  })
})
