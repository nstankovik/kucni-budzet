import type { Category, Location } from '../lib/refData'
import { formatRSD } from '../lib/money'
import { formatDate } from '../lib/dates'
import type { ReviewRow, RowStatus } from './commitImport'

export type Filter = 'svi' | RowStatus | 'razvrstavanje' | 'lokacija'
const STATUS: Record<RowStatus, [string, string]> = {
  novo: ['Novo', 'bg-sky-50 text-sky-800'], spojeno: ['Spojeno', 'bg-emerald-50 text-emerald-800'],
  postoji: ['Već postoji', 'bg-slate-100 text-slate-600'], vise: ['Više kandidata', 'bg-amber-50 text-amber-800'],
}
const TARGET: Record<string, string> = { cheque: 'ček iz knjige', manual: 'ručno uneto', bill: 'račun', pair: 'druga strana konverzije' }

export function matchesFilter(r: ReviewRow, f: Filter, unknownId: number | undefined) {
  if (f === 'svi') return true
  if (f === 'razvrstavanje') return r.category_id === unknownId
  if (f === 'lokacija') return r.needsReview
  return r.status === f
}

export function ReviewTable({ rows, filter, currency, categories, locations, unknownId, onChange }: {
  rows: ReviewRow[]; filter: Filter; currency: string; categories: Category[]; locations: Location[]; unknownId?: number
  onChange: (index: number, patch: Partial<ReviewRow>) => void
}) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
          <tr><th className="p-2">Uvezi</th><th className="p-2">Datum</th><th className="p-2">Opis</th><th className="p-2 text-right">Iznos</th><th className="p-2">Kategorija</th><th className="p-2">Lokacija</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => !matchesFilter(r, filter, unknownId) ? null : (
            <tr key={r.t.dedupeKey} className={r.status === 'postoji' ? 'text-slate-400' : ''}>
              <td className="p-2"><input type="checkbox" aria-label="Uvezi" className="h-4 w-4 accent-brand-700" disabled={r.status === 'postoji'}
                checked={r.selected} onChange={(e) => onChange(i, { selected: e.target.checked })} /></td>
              <td className="num whitespace-nowrap p-2">{formatDate(r.t.date)}</td>
              <td className="max-w-xs p-2">
                <p className="truncate font-medium">{r.merchant ?? r.t.counterparty ?? r.t.description ?? r.t.kind}</p>
                {r.t.counterparty && r.merchant !== r.t.counterparty && <p className="truncate text-xs text-slate-400">{r.t.counterparty}</p>}
                <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-xs ${STATUS[r.status][1]}`}>
                  {STATUS[r.status][0]}{r.target ? ` · ${TARGET[r.target.type]}` : ''}
                </span>
                {r.needsReview && <span className="ml-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800">proveri lokaciju</span>}
              </td>
              <td className={`num whitespace-nowrap p-2 text-right ${r.t.para > 0 ? 'text-emerald-700' : ''}`}>
                {formatRSD(r.t.para)}{currency !== 'RSD' && <span className="block text-xs text-slate-400">{formatRSD(r.t.paraRsd)} RSD</span>}
              </td>
              <td className="p-2">
                <select aria-label="Kategorija" className="field py-1.5 text-sm" disabled={r.status === 'postoji'} value={r.category_id}
                  onChange={(e) => onChange(i, { category_id: Number(e.target.value), category_source: 'manual' })}>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </td>
              <td className="p-2">
                <select aria-label="Lokacija" className="field py-1.5 text-sm" disabled={r.status === 'postoji'} value={r.location_id}
                  onChange={(e) => onChange(i, { location_id: Number(e.target.value), location_source: 'manual', needsReview: false })}>
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
