import type { ParsedStatement } from './types'

/** Prethodno stanje + promet mora biti jednako novom stanju. */
export function checkTotals(s: Pick<ParsedStatement, 'opening' | 'closing' | 'txns'>): { ok: boolean; diff: number } {
  const computed = s.opening + s.txns.reduce((sum, t) => sum + t.para, 0)
  const diff = s.closing - computed
  return { ok: diff === 0, diff }
}

/** Osnovni broj naloga za spajanje dve strane konverzije: "aik:rsd:1002263088264427-4" ↔ "aik:eur:1002263088264427/1". */
export function base(dedupeKey: string): string {
  return dedupeKey.replace(/^aik:(rsd|eur):/, '').split(/[-/]/)[0]
}
