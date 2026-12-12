import type { ParsedTxn } from '../import-izvod/types'
import type { RuleCtx } from './types'
import { findPayee, matches, sortRules, textOf } from './match'

export type LocationSource = 'manual' | 'rule' | 'bill' | 'payee' | 'seed' | 'address' | 'card' | 'default'
export type Located = { location_id: number; location_source: LocationSource; needsReview?: true }

/** Lokacija po redosledu: ručno → korisničko pravilo → račun → primalac → početno pravilo → adresa → kartica → Zajedničko. */
export function resolveLocation(t: ParsedTxn, ctx: RuleCtx, opts: { manual?: number; billLocation?: number } = {}): Located {
  if (opts.manual) return { location_id: opts.manual, location_source: 'manual' }
  const text = textOf(t)
  const rules = sortRules(ctx.rules)
  const user = rules.find((r) => r.source === 'user' && r.location_id && matches(r.pattern, text))
  if (user) return { location_id: user.location_id!, location_source: 'rule' }
  if (opts.billLocation) return { location_id: opts.billLocation, location_source: 'bill' }
  const payee = findPayee(ctx.payees, text)
  if (payee?.default_location_id) return { location_id: payee.default_location_id, location_source: 'payee' }
  const seed = rules.find((r) => r.source === 'seed' && r.location_id && matches(r.pattern, text))
  if (seed) return { location_id: seed.location_id!, location_source: 'seed' }
  if (/VALJEV/i.test(text)) return { location_id: 1, location_source: 'address' }
  if (/VRANJ/i.test(text)) return { location_id: 2, location_source: 'address' }
  const card = t.card4 ? ctx.cards.find((c) => c.last4 === t.card4) : undefined
  if (card?.default_location_id) return { location_id: card.default_location_id, location_source: 'card' }
  return payee ? { location_id: ctx.zajednicko, location_source: 'default', needsReview: true } : { location_id: ctx.zajednicko, location_source: 'default' }
}
