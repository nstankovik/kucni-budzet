import { isoDate, type Period } from '../lib/dates'

export function DataStatus({ ytd, today, coverage, unsorted, outstandingCheques }: {
  ytd: Period; today: Date; coverage: Set<string>; unsorted: number; outstandingCheques: number | null
}) {
  const missing: string[] = []
  const last = new Date(Math.min(ytd.to.getTime(), today.getTime()))
  for (let d = new Date(ytd.from); d <= last; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const key = isoDate(new Date(d.getFullYear(), d.getMonth(), 1))
    if (!coverage.has(key)) missing.push(`${d.getMonth() + 1}/${d.getFullYear()}`)
  }
  return (
    <section className="card p-3 text-sm" aria-label="Stanje podataka">
      <h2 className="mb-2 font-semibold">Stanje podataka</h2>
      <ul className="space-y-1 text-slate-700">
        <li>{missing.length ? <>Izvodi: {missing.map((m) => <span key={m} className="mr-1 inline-block rounded bg-amber-50 px-1.5 text-amber-800">nedostaje izvod {m}</span>)}</> : 'Izvodi: svi meseci su uvezeni ✓'}</li>
        <li>Za razvrstavanje u periodu: <strong>{unsorted}</strong></li>
        {outstandingCheques !== null && <li>Nerealizovani čekovi: <strong>{outstandingCheques}</strong></li>}
      </ul>
    </section>
  )
}
