import type { PeriodKind } from '../lib/dates'

export type PayKind = 'kartica' | 'nalog' | 'cek' | 'gotovina' | 'rucno'
export type Filters = { period: PeriodKind; ref: string; location?: number; card?: number; kind?: PayKind }

export const PAY_KINDS: Record<PayKind, string> = { kartica: 'Kartica', nalog: 'Nalog', cek: 'Ček', gotovina: 'Gotovina (bankomat)', rucno: 'Ručno' }

export function filtersFromParams(p: URLSearchParams, today: string): Filters {
  const period = (['MTD', 'QTD', 'YTD'].includes(p.get('period') ?? '') ? p.get('period') : 'MTD') as PeriodKind
  const n = (k: string) => (p.get(k) ? Number(p.get(k)) : undefined)
  return { period, ref: p.get('ref') ?? today, location: n('lokacija'), card: n('kartica'), kind: (p.get('nacin') as PayKind) || undefined }
}
