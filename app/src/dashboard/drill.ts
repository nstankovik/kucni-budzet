// Link sa iznosa u izveštaju na listu transakcija sa istim filterima (kategorija ili grupa, period, lokacija, kartica).
import { isoDate, type Period } from '../lib/dates'
import type { Filters } from './filters'

export function drillHref(o: { category?: number; group?: string; period: Period; filters: Pick<Filters, 'location' | 'card' | 'kind'> }): string {
  const p = new URLSearchParams({ od: isoDate(o.period.from), do: isoDate(o.period.to) })
  if (o.category != null) p.set('kategorija', String(o.category))
  else if (o.group) p.set('grupa', o.group)
  else if (o.filters.kind === 'gotovina') p.set('grupa', 'gotovina')
  if (o.filters.location) p.set('lokacija', String(o.filters.location))
  if (o.filters.card) p.set('kartica', String(o.filters.card))
  if (o.filters.kind && o.filters.kind !== 'gotovina') p.set('nacin', o.filters.kind)
  return `/transakcije?${p.toString()}`
}
