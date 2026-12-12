import { formatRSD } from '../lib/money'
import type { Card, Location } from '../lib/refData'
import { cardLabel } from '../lib/labels'
import { GROUP_ORDER, type Report } from './report'
import { isoDate, type Period } from '../lib/dates'
import type { ReportLine } from './report'

export function Matrix({ byLocation, locations, lines, cards, cur }: { byLocation: Record<number, Report>; locations: Location[]; lines: ReportLine[]; cards: Card[]; cur: Period }) {
  const groups = GROUP_ORDER.filter(([k]) => k !== 'prihod')
  const val = (loc: number, kind: string) => byLocation[loc]?.groups.find((g) => g.kind === kind)?.cols.cur ?? 0
  const from = isoDate(cur.from), to = isoDate(cur.to)
  const cardCols = [...cards.map((c) => ({ id: c.id as number | null, label: cardLabel(c) })), { id: null, label: 'Bez kartice' }]
  const byCard = (loc: number, card: number | null) => -lines.filter((l) => l.location_id === loc && l.card_id === card && l.day >= from && l.day <= to).reduce((s, l) => s + l.amount, 0)
  const th = 'p-2 text-right font-medium'
  return (
    <section className="card p-3" aria-label="Matrice">
      <h2 className="mb-2 font-semibold">Matrice (tekući period)</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-x-auto">
          <table className="w-full text-xs" aria-label="Lokacija × grupa">
            <thead className="bg-slate-50 text-slate-500"><tr><th className="p-2 text-left">Grupa</th>{locations.map((l) => <th key={l.id} className={th}>{l.name}</th>)}<th className={th}>Ukupno</th></tr></thead>
            <tbody>
              {groups.map(([k, label]) => {
                const row = locations.map((l) => val(l.id, k))
                if (row.every((v) => v === 0)) return null
                return <tr key={k} className="border-t border-slate-100"><td className="p-2">{label}</td>{row.map((v, i) => <td key={i} className="num p-2 text-right">{formatRSD(v)}</td>)}<td className="num p-2 text-right font-medium">{formatRSD(row.reduce((a, b) => a + b, 0))}</td></tr>
              })}
              <tr className="border-t-2 border-slate-200 font-medium"><td className="p-2">Ukupno</td>{locations.map((l) => <td key={l.id} className="num p-2 text-right">{formatRSD(byLocation[l.id]?.totals.expense.cur ?? 0)}</td>)}
                <td className="num p-2 text-right">{formatRSD(locations.reduce((s, l) => s + (byLocation[l.id]?.totals.expense.cur ?? 0), 0))}</td></tr>
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs" aria-label="Lokacija × kartica">
            <thead className="bg-slate-50 text-slate-500"><tr><th className="p-2 text-left">Lokacija</th>{cardCols.map((c) => <th key={String(c.id)} className={th}>{c.label}</th>)}</tr></thead>
            <tbody>
              {locations.map((l) => <tr key={l.id} className="border-t border-slate-100"><td className="p-2">{l.name}</td>{cardCols.map((c) => <td key={String(c.id)} className="num p-2 text-right">{formatRSD(byCard(l.id, c.id))}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
