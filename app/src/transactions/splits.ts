import { formatRSD } from '../lib/money'

/** Deli iznos (u parama) po procentima; ostatak ide prvoj lokaciji pa je zbir uvek tačan. */
export function splitByPercent(total: number, parts: { location_id: number; pct: number }[]) {
  const out = parts.map((p) => ({ location_id: p.location_id, para: Math.trunc((total * p.pct) / 100) }))
  const rest = total - out.reduce((s, p) => s + p.para, 0)
  if (out.length) out[0].para += rest
  return out
}

export function splitError(total: number, paras: number[], pcts?: number[]): string | null {
  if (pcts && Math.abs(pcts.reduce((s, p) => s + p, 0) - 100) > 0.001) return 'Procenti moraju da daju ukupno 100 %.'
  const sum = paras.reduce((s, p) => s + p, 0)
  if (sum !== total) return `Zbir podele (${formatRSD(sum)}) nije jednak iznosu (${formatRSD(total)}).`
  return null
}
