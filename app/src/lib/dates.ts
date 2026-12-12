// Periodi za izveštaj (odluka 10): MTD, QTD, YTD i isti period prošle godine.
export type PeriodKind = 'MTD' | 'QTD' | 'YTD'
export type Period = { from: Date; to: Date }

const day = (y: number, m: number, d: number) => new Date(y, m, d)
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate()
const atMidnight = (x: Date) => day(x.getFullYear(), x.getMonth(), x.getDate())

/** Period koji sadrži `ref`; završava se danas ako je u toku, inače poslednjim danom perioda. */
export function period(kind: PeriodKind, ref: Date, today: Date = new Date()): Period {
  const y = ref.getFullYear()
  const startMonth = kind === 'MTD' ? ref.getMonth() : kind === 'QTD' ? Math.floor(ref.getMonth() / 3) * 3 : 0
  const endMonth = kind === 'MTD' ? ref.getMonth() : kind === 'QTD' ? startMonth + 2 : 11
  const from = day(y, startMonth, 1)
  const end = day(y, endMonth, daysIn(y, endMonth))
  const t = atMidnight(today)
  return { from, to: t >= from && t <= end ? t : end }
}

const minusYear = (x: Date) => day(x.getFullYear() - 1, x.getMonth(), Math.min(x.getDate(), daysIn(x.getFullYear() - 1, x.getMonth())))

export function samePeriodPY(p: Period): Period {
  return { from: minusYear(p.from), to: minusYear(p.to) }
}

/** Prethodni period iste dužine (PM): prethodni mesec za MTD, prethodni kvartal za QTD. Za YTD nema smisla → null.
 *  Ako se period završava poslednjim danom meseca, i prethodni se završava poslednjim danom; inače istim danom (ograničeno na kraj meseca). */
export function previousPeriod(p: Period, kind: PeriodKind): Period | null {
  if (kind === 'YTD') return null
  const n = kind === 'MTD' ? 1 : 3
  const from = day(p.from.getFullYear(), p.from.getMonth() - n, 1)
  const ty = p.to.getFullYear(), tm = p.to.getMonth() - n
  const endOfMonth = p.to.getDate() === daysIn(p.to.getFullYear(), p.to.getMonth())
  const target = day(ty, tm, 1)
  const last = daysIn(target.getFullYear(), target.getMonth())
  return { from, to: day(target.getFullYear(), target.getMonth(), endOfMonth ? last : Math.min(p.to.getDate(), last)) }
}

/** Datum u obliku YYYY-MM-DD (lokalno vreme). */
export const isoDate = (x: Date) => x.toLocaleDateString('sv-SE')

/** "2026-12-12" → "12.12.2026." */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}.${m}.${y}.`
}

const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar']
/** "2026-12-01" → "decembar 2026." */
export function formatMonth(iso: string): string {
  const [y, m] = iso.split('-')
  return `${MONTHS[Number(m) - 1]} ${y}.`
}
