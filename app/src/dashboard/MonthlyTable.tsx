import { formatRSD } from '../lib/money'
import type { MonthRow } from './monthly'
import { Delta } from './Kpi'

const NAMES = ['Januar', 'Februar', 'Mart', 'April', 'Maj', 'Jun', 'Jul', 'Avgust', 'Septembar', 'Oktobar', 'Novembar', 'Decembar']
const pct = (cur: number, base: number) => (base === 0 ? null : Math.round(((cur - base) / Math.abs(base)) * 1000) / 10)

/** Mesečna analiza: svaki mesec prema istom mesecu prošle godine (PY) i prethodnom mesecu (PM). */
export function MonthlyTable({ rows, year, showIncome }: { rows: MonthRow[]; year: number; showIncome: boolean }) {
  const past = rows.filter((r) => !r.future)
  const tot = past.reduce((s, r) => ({ e: s.e + r.expense, ePy: s.ePy + r.expensePy, i: s.i + r.income, iPy: s.iPy + r.incomePy, r: s.r + r.result, rPy: s.rPy + r.resultPy }),
    { e: 0, ePy: 0, i: 0, iPy: 0, r: 0, rPy: 0 })
  const th = 'p-2 text-right font-medium'
  return (
    <section className="card overflow-hidden" aria-label="Mesečna analiza">
      <div className="border-b border-slate-100 p-3">
        <h2 className="font-semibold">Mesečna analiza {year}.</h2>
        <p className="text-xs text-slate-500">Svaki mesec prema istom mesecu {year - 1}. (PY) i prethodnom mesecu (PM). Tekući mesec se poredi do istog dana.</p>
      </div>
      <div className="overflow-x-auto">
        <table aria-label="Mesečna analiza" className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="p-2 text-left font-medium">Mesec</th>
              <th className={th}>Rashodi</th><th className={th}>PY</th><th className={th}>Δ % PY</th><th className={th}>PM</th><th className={th}>Δ % PM</th>
              {showIncome && <><th className={th}>Prihodi</th><th className={th}>Rezultat</th><th className={th}>Rezultat PY</th></>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.month} className={`border-t border-slate-100 ${r.future ? 'text-slate-400' : ''}`}>
                <td className="p-2">{NAMES[i]}{r.partial && <span className="ml-1 text-xs text-slate-500">(do danas)</span>}</td>
                <td className="num p-2 text-right">{r.future ? '—' : formatRSD(r.expense)}</td>
                <td className="num p-2 text-right text-slate-500">{formatRSD(r.expensePy)}</td>
                <td className="num p-2 text-right">{r.future ? '' : <Delta pct={pct(r.expense, r.expensePy)} goodWhenUp={false} />}</td>
                <td className="num p-2 text-right text-slate-500">{r.future ? '—' : formatRSD(r.expensePm)}</td>
                <td className="num p-2 text-right">{r.future ? '' : <Delta pct={pct(r.expense, r.expensePm)} goodWhenUp={false} />}</td>
                {showIncome && <>
                  <td className="num p-2 text-right">{r.future ? '—' : formatRSD(r.income)}</td>
                  <td className="num p-2 text-right font-medium">{r.future ? '—' : formatRSD(r.result)}</td>
                  <td className="num p-2 text-right text-slate-500">{formatRSD(r.resultPy)}</td>
                </>}
              </tr>
            ))}
            <tr className="border-t-2 border-slate-300 font-semibold">
              <td className="p-2">Ukupno (do danas)</td>
              <td className="num p-2 text-right">{formatRSD(tot.e)}</td>
              <td className="num p-2 text-right text-slate-500">{formatRSD(tot.ePy)}</td>
              <td className="num p-2 text-right"><Delta pct={pct(tot.e, tot.ePy)} goodWhenUp={false} /></td>
              <td /><td />
              {showIncome && <><td className="num p-2 text-right">{formatRSD(tot.i)}</td><td className="num p-2 text-right">{formatRSD(tot.r)}</td><td className="num p-2 text-right text-slate-500">{formatRSD(tot.rPy)}</td></>}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  )
}
