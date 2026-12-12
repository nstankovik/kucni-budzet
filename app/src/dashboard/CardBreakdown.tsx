import { formatRSD } from '../lib/money'
import type { Card, Category } from '../lib/refData'
import { cardLabel } from '../lib/labels'
import { isoDate, type Period } from '../lib/dates'
import type { ReportLine } from './report'

/** Po kartici: ukupno, glavne kategorije i top 10 prodavaca u tekućem periodu. */
export function CardBreakdown({ lines, cards, categories, cur }: { lines: ReportLine[]; cards: Card[]; categories: Category[]; cur: Period }) {
  const from = isoDate(cur.from), to = isoDate(cur.to)
  const inCur = lines.filter((l) => l.day >= from && l.day <= to)
  const groups = [...cards.map((c) => ({ key: c.id as number | null, title: `${cardLabel(c)} · ${c.holder_name}` })), { key: null, title: 'Nalozi, čekovi i računi (bez kartice)' }]
  return (
    <section className="card p-3" aria-label="Po kartici">
      <h2 className="mb-3 font-semibold">Po kartici</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {groups.map((g) => {
          const ls = inCur.filter((l) => l.card_id === g.key)
          const total = -ls.reduce((s, l) => s + l.amount, 0)
          const agg = (key: (l: ReportLine) => string) => {
            const m = new Map<string, number>(); for (const l of ls) m.set(key(l), (m.get(key(l)) ?? 0) - l.amount)
            return [...m.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
          }
          const cats = agg((l) => categories.find((c) => c.id === l.category_id)?.name ?? 'Za razvrstavanje').slice(0, 3)
          const merchants = agg((l) => l.merchant ?? (l.kind === 'racun' ? 'Računi' : l.kind === 'raspodela' ? 'Raspodela gotovine' : '—')).slice(0, 10)
          const max = merchants[0]?.[1] ?? 1
          return (
            <div key={String(g.key)} className="rounded-lg border border-slate-100 p-3">
              <p className="text-sm text-slate-500">{g.title}</p>
              <p className="num text-lg font-semibold">{formatRSD(total)} <span className="text-xs font-normal text-slate-400">RSD</span></p>
              <p className="mt-1 text-xs text-slate-500">{cats.map(([n, v]) => `${n} ${Math.round((v / (total || 1)) * 100)} %`).join(' · ') || 'Nema troškova'}</p>
              <ol className="mt-2 space-y-1 text-xs" aria-label={`Top prodavci ${g.title}`}>
                {merchants.map(([n, v]) => (
                  <li key={n} className="grid grid-cols-[1fr_auto] items-center gap-2">
                    <span className="relative truncate"><span aria-hidden className="absolute inset-y-0 left-0 rounded bg-brand-50" style={{ width: `${(v / max) * 100}%` }} /><span className="relative px-1">{n}</span></span>
                    <span className="num text-slate-600">{formatRSD(v)}</span>
                  </li>
                ))}
              </ol>
            </div>
          )
        })}
      </div>
    </section>
  )
}
