import { Link } from 'react-router'
import { formatRSD } from '../lib/money'
import { formatDate } from '../lib/dates'
import type { ReportLine } from './report'

export function DrillPanel({ title, lines, onClose }: { title: string; lines: ReportLine[]; onClose: () => void }) {
  const total = -lines.reduce((s, l) => s + l.amount, 0)
  return (
    <section aria-label="Stavke" className="card p-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <button type="button" className="btn-ghost px-3 py-1" onClick={onClose}>Zatvori</button>
      </div>
      <ul className="divide-y divide-slate-100 text-sm">
        {lines.map((l, i) => {
          const month = l.day.slice(0, 7)
          const to = l.bill_id ? `/racuni?mesec=${month}` : l.transaction_id ? `/transakcije?mesec=${month}` : '/gotovina/nova'
          return (
            <li key={i} className="flex items-center justify-between gap-2 py-1.5">
              <Link to={to} className="truncate hover:underline">
                <span className="num text-slate-500">{formatDate(l.day)}</span> · {l.merchant ?? (l.bill_id ? 'Račun' : l.kind === 'raspodela' ? 'Raspodela gotovine' : 'Transakcija')}
              </Link>
              <span className="num">{formatRSD(-l.amount)}</span>
            </li>
          )
        })}
      </ul>
      <p className="num mt-2 border-t border-slate-200 pt-2 text-right font-semibold">Ukupno {formatRSD(total)}</p>
    </section>
  )
}
