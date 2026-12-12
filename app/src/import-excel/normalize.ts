// Čišćenje vrednosti iz Računi.xlsx: iznosi kao tekst, zbirovi, evri, datumi kao tekst, mešani nazivi meseci.
import { parseAmount } from '../lib/money'

export type Amount = { para: number; currency: 'RSD' | 'EUR'; note?: 'zbir' }

export function normalizeAmount(v: unknown): Amount | null {
  if (v == null) return null
  if (typeof v === 'number') return { para: Math.round(v * 100), currency: 'RSD' }
  const s = String(v).replace(/ /g, ' ').trim()
  if (!s || /^na$/i.test(s)) return null
  const eur = s.match(/^([\d.,]+)\s*eur$/i)
  if (eur) return { para: parseAmount(eur[1]).para, currency: 'EUR' }
  const p = parseAmount(s)
  return p.note ? { para: p.para, currency: 'RSD', note: 'zbir' } : { para: p.para, currency: 'RSD' }
}

export function normalizeDate(v: unknown): string | null {
  if (v == null || v === '') return null
  if (v instanceof Date) return v.toLocaleDateString('sv-SE')
  const m = String(v).trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})\.?$/)
  if (!m) return null
  const y = m[3].length === 2 ? `20${m[3]}` : m[3]
  return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
}

const MONTHS: Record<string, number> = {
  januar: 1, februar: 2, mart: 3, 'märz': 3, marz: 3, april: 4, maj: 5, mai: 5, jun: 6, juni: 6, jul: 7, juli: 7, avgust: 8, august: 8,
  septembar: 9, september: 9, oktobar: 10, oktober: 10, novembar: 11, november: 11, decembar: 12, dezember: 12,
}
export function normalizeMonth(name: unknown): number | null {
  return typeof name === 'string' ? MONTHS[name.trim().toLowerCase()] ?? null : null
}
