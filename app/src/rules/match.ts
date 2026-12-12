import type { ParsedTxn } from '../import-izvod/types'
import type { PayeeRef, Rule } from './types'

export const textOf = (t: Pick<ParsedTxn, 'counterparty' | 'description'>) => [t.counterparty, t.description].filter(Boolean).join(' ')

const cache = new Map<string, RegExp | null>()
function re(pattern: string): RegExp | null {
  if (!cache.has(pattern)) { try { cache.set(pattern, new RegExp(pattern, 'i')) } catch { cache.set(pattern, null) } }
  return cache.get(pattern)!
}
export const matches = (pattern: string | null, text: string) => !!pattern && !!re(pattern)?.test(text)

/** Redosled: manji prioritet prvi, korisnička pre početnih, novija pre starijih. */
export function sortRules(rules: Rule[]): Rule[] {
  return [...rules].sort((a, b) => a.priority - b.priority || (a.source === b.source ? 0 : a.source === 'user' ? -1 : 1) || b.id - a.id)
}

export function findPayee(payees: PayeeRef[], text: string): PayeeRef | undefined {
  return payees.find((p) => matches(p.match_pattern, text))
}
