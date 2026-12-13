import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { formatRSD } from '../lib/money'
import { formatDate } from '../lib/dates'
import { cardLabel } from '../lib/labels'
import type { Card, Category, Location } from '../lib/refData'
import type { ReportLine } from './report'

const KIND: Record<string, string> = { kartica: 'Kartica', nalog: 'Nalog', cek: 'Ček', naknada: 'Naknada', konverzija: 'Konverzija', rucno: 'Ručno', racun: 'Račun', raspodela: 'Raspodela gotovine', ostalo: 'Ostalo' }

/** Pregled stavki iza iznosa iz izveštaja, samo za čitanje (jedan klik). Dupli klik ili link vodi na Transakcije. */
export function ReportDetail({ title, subtitle, lines, total, income, href, categories, locations, cards, onClose }: {
  title: string; subtitle: string; lines: ReportLine[]; total: number; income: boolean; href: string
  categories: Category[]; locations: Location[]; cards: Card[]; onClose: () => void
}) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, [title, subtitle])
  const showCategory = new Set(lines.map((l) => l.category_id)).size > 1
  return (
    <section ref={ref} aria-label="Pregled stavki" className="card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm text-slate-500">{subtitle} · {lines.length} stavki · ukupno <span className="num font-medium text-slate-800">{formatRSD(total)} RSD</span></p>
        </div>
        <div className="flex gap-2">
          <Link to={href} className="btn-ghost">Otvori u Transakcijama</Link>
          <button type="button" className="btn-ghost" onClick={onClose} aria-label="Zatvori pregled">Zatvori</button>
        </div>
      </div>
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-sm" aria-label="Stavke iznosa">
          <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="p-2 text-left">Datum</th><th className="p-2 text-left">Naziv</th>
              {showCategory && <th className="p-2 text-left">Kategorija</th>}
              <th className="p-2 text-left">Lokacija</th><th className="hidden p-2 text-left md:table-cell">Kartica / način</th><th className="p-2 text-right">Iznos</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const card = cards.find((c) => c.id === l.card_id)
              return (
                <tr key={`${l.transaction_id ?? 'b' + (l.bill_id ?? i)}-${i}`} className="border-t border-slate-100">
                  <td className="whitespace-nowrap p-2">{formatDate(l.day)}</td>
                  <td className="p-2">{l.merchant ?? KIND[l.kind] ?? '—'}</td>
                  {showCategory && <td className="p-2 text-slate-600">{categories.find((c) => c.id === l.category_id)?.name ?? 'Za razvrstavanje'}</td>}
                  <td className="p-2 text-slate-600">{locations.find((x) => x.id === l.location_id)?.name ?? ''}</td>
                  <td className="hidden p-2 text-slate-600 md:table-cell">{card ? cardLabel(card) : KIND[l.kind] ?? l.kind}</td>
                  <td className="num p-2 text-right">{formatRSD(income ? l.amount : -l.amount)}</td>
                </tr>
              )
            })}
            {!lines.length && <tr><td colSpan={6} className="p-4 text-center text-slate-500">Nema stavki.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}
