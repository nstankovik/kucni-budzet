// Novac se računa u celim parama (odluka 8): bez decimalnih grešaka u zbirovima.

export type Parsed = { para: number; note?: 'zbir' }

function parseOne(raw: string, original: string): number {
  let s = raw.replace(/[\s ]/g, '')
  const neg = s.startsWith('-')
  if (neg) s = s.slice(1)
  const lastDot = s.lastIndexOf('.')
  const lastComma = s.lastIndexOf(',')
  let intPart = s
  let frac = ''
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = Math.max(lastDot, lastComma)
    intPart = s.slice(0, dec)
    frac = s.slice(dec + 1)
  } else if (lastComma >= 0) {
    if (/,\d{1,2}$/.test(s)) { intPart = s.slice(0, lastComma); frac = s.slice(lastComma + 1) }
  } else if (lastDot >= 0) {
    const dots = s.split('.').length - 1
    if (!(dots > 1 || /\.\d{3}$/.test(s))) { intPart = s.slice(0, lastDot); frac = s.slice(lastDot + 1) }
  }
  intPart = intPart.replace(/[.,]/g, '')
  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(frac)) throw new Error(`Neispravan iznos: "${original}"`)
  const para = Number(intPart) * 100 + Number(frac.padEnd(2, '0') || '0')
  return neg ? -para : para
}

export function parseAmount(input: string | number): Parsed {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) throw new Error(`Neispravan iznos: "${input}"`)
    return { para: Math.round(input * 100) }
  }
  const s = input.trim()
  if (s.includes('+')) {
    return { para: s.split('+').reduce((sum, part) => sum + parseOne(part, input), 0), note: 'zbir' }
  }
  return { para: parseOne(s, input) }
}

export function formatRSD(para: number): string {
  const neg = para < 0
  const abs = Math.abs(Math.round(para))
  const int = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const frac = (abs % 100).toString().padStart(2, '0')
  return `${neg ? '-' : ''}${int},${frac}`
}

/** Iz baze (numeric kao string ili broj) u pare. */
export const toPara = (v: string | number | null | undefined): number => (v == null ? 0 : Math.round(Number(v) * 100))
/** Iz para u vrednost za bazu. */
export const fromPara = (para: number): string => (para / 100).toFixed(2)
