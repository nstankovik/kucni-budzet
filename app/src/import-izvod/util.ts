import { parseAmount } from '../lib/money'

export const AMOUNT_RE = /^-?[\d,]+\.\d{2}$/
export const amount = (s: string) => parseAmount(s).para

/** "02.02.26", "02-02-26", "02.02.2026" → "2026-02-02" */
export function date(s: string): string {
  const m = s.trim().match(/^(\d{2})[.-](\d{2})[.-](\d{2}|\d{4})\.?$/)
  if (!m) throw new Error(`Neispravan datum: "${s}"`)
  const y = m[3].length === 2 ? `20${m[3]}` : m[3]
  return `${y}-${m[2]}-${m[1]}`
}

const NOISE = [/^Asseco SEE/, /aikbank\.rs/i, /Bulevar Arsenija/, /^AikBank ad Beograd/, /Žiro račun kod NBS/, /^Strana:/, /Štampano:/]
export const isNoise = (text: string) => NOISE.some((re) => re.test(text))
