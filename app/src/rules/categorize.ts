import type { ParsedTxn } from '../import-izvod/types'
import type { RuleCtx } from './types'
import { findPayee, matches, sortRules, textOf } from './match'
import { cleanMerchant } from './merchant'

export type CategorySource = 'manual' | 'rule' | 'bill' | 'payee' | 'seed' | 'default'
export type Categorized = {
  category_id: number; category_source: CategorySource; class: 'expense' | 'income' | 'internal'; merchant: string | null; payee_id: number | null
}

/** Kategorija po redosledu: ručno → korisničko pravilo → račun → primalac → početno pravilo → „Za razvrstavanje“. */
export function categorize(t: ParsedTxn, ctx: RuleCtx, opts: { manualCategory?: number; billCategory?: number } = {}): Categorized {
  const text = textOf(t)
  const rules = sortRules(ctx.rules)
  const byName = (n: string) => ctx.categories.find((c) => c.name === n)!.id
  const payee = findPayee(ctx.payees, text)
  let category_id: number
  let category_source: CategorySource
  const userRule = rules.find((r) => r.source === 'user' && r.category_id && matches(r.pattern, text))
  const seedRule = rules.find((r) => r.source === 'seed' && r.category_id && matches(r.pattern, text))

  if (opts.manualCategory) { category_id = opts.manualCategory; category_source = 'manual' }
  else if (userRule) { category_id = userRule.category_id!; category_source = 'rule' }
  else if (opts.billCategory) { category_id = opts.billCategory; category_source = 'bill' }
  else if (payee?.default_category_id) { category_id = payee.default_category_id; category_source = 'payee' }
  else if (seedRule) { category_id = seedRule.category_id!; category_source = 'seed' }
  else {
    category_source = 'default'
    category_id = t.kind === 'konverzija' ? byName('Interni prenos') : t.para > 0 ? byName('Ostali prihodi') : byName('Za razvrstavanje')
  }

  const kind = ctx.categories.find((c) => c.id === category_id)?.kind
  const cls = t.kind === 'konverzija' || kind === 'interni' ? 'internal' : t.para > 0 ? 'income' : 'expense'
  const named = rules.find((r) => r.merchant && matches(r.pattern, text))
  const merchant = named?.merchant ?? (t.kind === 'kartica' && t.counterparty ? cleanMerchant(t.counterparty) : t.kind === 'nalog' ? t.counterparty ?? null : null)
  return { category_id, category_source, class: cls, merchant, payee_id: payee?.id ?? null }
}
