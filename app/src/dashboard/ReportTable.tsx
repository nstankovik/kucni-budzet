import { useState } from 'react'
import { formatRSD } from '../lib/money'
import type { Cols, Report } from './report'
import { Delta } from './Kpi'

const pctText = (p: number | null) => (p === null ? '—' : `${p.toLocaleString('sr-Latn-RS')} %`)

export function ReportTable({ report, onDrill }: { report: Report; onDrill: (categoryId: number, name: string) => void }) {
  const [tab, setTab] = useState<'cur' | 'ytd'>('cur')
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const P = report.periodKind
  const single = P === 'YTD' // za YTD prvi blok je već YTD, pa se drugi ne ponavlja
  const curCls = single || tab === 'cur' ? '' : 'hidden lg:table-cell'
  const ytdCls = single ? 'hidden' : tab === 'ytd' ? '' : 'hidden lg:table-cell'
  const hasPm = !!report.periods.pm
  const PM = P === 'QTD' ? 'PQ' : 'PM'
  const cells = (c: Cols, goodWhenUp: boolean, first?: React.ReactNode) => (
    <>
      <td className={`num p-2 text-right ${curCls}`}>{first ?? formatRSD(c.cur)}</td>
      <td className={`num p-2 text-right text-slate-500 ${curCls}`}>{formatRSD(c.py)}</td>
      <td className={`num p-2 text-right ${curCls}`}>{formatRSD(c.delta)}</td>
      <td className={`num p-2 text-right ${curCls}`}><Delta pct={c.deltaPct} goodWhenUp={goodWhenUp} /></td>
      {hasPm && <>
        <td className={`num p-2 text-right text-slate-500 ${curCls}`}>{formatRSD(c.pm)}</td>
        <td className={`num p-2 text-right ${curCls}`}><Delta pct={c.pmDeltaPct} goodWhenUp={goodWhenUp} /></td>
      </>}
      <td className={`num p-2 text-right ${ytdCls}`}>{formatRSD(c.ytd)}</td>
      <td className={`num p-2 text-right text-slate-500 ${ytdCls}`}>{formatRSD(c.ytdPy)}</td>
      <td className={`num p-2 text-right ${ytdCls}`}>{formatRSD(c.ytdDelta)}</td>
      <td className={`num p-2 text-right ${ytdCls}`}><Delta pct={c.ytdDeltaPct} goodWhenUp={goodWhenUp} /></td>
    </>
  )
  const t = report.totals
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 p-3">
        <h2 className="font-semibold">Izveštaj</h2>
        {!single && <div role="tablist" aria-label="Kolone" className="flex rounded-lg bg-slate-100 p-0.5 text-sm lg:hidden">
          {(['cur', 'ytd'] as const).map((k) => (
            <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`rounded-md px-3 py-1 ${tab === k ? 'bg-white font-medium shadow-sm' : 'text-slate-600'}`}>{k === 'cur' ? P : 'YTD'}</button>
          ))}
        </div>}
      </div>
      <div className="overflow-x-auto">
        <table aria-label="Izveštaj" className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="p-2 text-left">Stavka</th>
              {[P, `${P} PY`, 'Δ', 'Δ %', ...(hasPm ? [PM, `Δ % ${PM}`] : [])].map((h, i) => <th key={`c${i}`} className={`p-2 text-right ${curCls}`}>{h}</th>)}
              {['YTD', 'YTD PY', 'Δ', 'Δ %'].map((h, i) => <th key={`y${i}`} className={`p-2 text-right ${ytdCls}`}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {report.groups.map((g) => {
              const income = g.kind === 'prihod'
              const open = !closed.has(g.kind)
              return [
                <tr key={g.kind} className="border-t border-slate-200 bg-slate-50/60 font-semibold">
                  <td className="p-2">
                    <button type="button" aria-expanded={open} className="flex items-center gap-1 text-left"
                      onClick={() => { const s = new Set(closed); if (open) s.add(g.kind); else s.delete(g.kind); setClosed(s) }}>
                      <span aria-hidden className="w-3 text-slate-400">{open ? '▾' : '▸'}</span>{g.label}
                    </button>
                  </td>
                  {cells(g.cols, income)}
                </tr>,
                ...(open ? g.rows.map((r) => (
                  <tr key={`${g.kind}-${r.category_id}`} className="border-t border-slate-100">
                    <td className="p-2 pl-7 text-slate-700">{r.name}</td>
                    {cells(r.cols, income, income ? undefined : (
                      <button type="button" aria-label={`${r.name}: ${formatRSD(r.cols.cur)}`} className="num text-brand-700 underline-offset-2 hover:underline"
                        onClick={() => onDrill(r.category_id, r.name)}>{formatRSD(r.cols.cur)}</button>
                    ))}
                  </tr>
                )) : []),
              ]
            })}
            <tr className="border-t-2 border-slate-300 font-semibold"><td className="p-2">Ukupno rashodi</td>{cells(t.expense, false)}</tr>
            {report.showIncome && <>
              <tr className="font-semibold text-brand-800"><td className="p-2">= Rezultat</td>{cells(t.result, true)}</tr>
              <tr className="text-slate-600">
                <td className="p-2">Stopa štednje</td>
                <td className={`num p-2 text-right ${curCls}`}>{pctText(t.savingsRate.cur)}</td><td className={`num p-2 text-right ${curCls}`}>{pctText(t.savingsRate.py)}</td>
                <td className={curCls} /><td className={curCls} />{hasPm && <><td className={curCls} /><td className={curCls} /></>}
                <td className={`num p-2 text-right ${ytdCls}`}>{pctText(t.savingsRate.ytd)}</td><td className={`num p-2 text-right ${ytdCls}`}>{pctText(t.savingsRate.ytdPy)}</td>
                <td className={ytdCls} /><td className={ytdCls} />
              </tr>
            </>}
          </tbody>
        </table>
      </div>
    </section>
  )
}
