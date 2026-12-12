import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatRSD } from '../lib/money'
import type { Location } from '../lib/refData'
import { AXIS, GRID, LOCATION_COLOR } from './theme'
import { GROUP_ORDER, type Report } from './report'

/** Valjevo · Vranje · Zajedničko: grupe rashoda u tekućem periodu (izveštaji po lokaciji se računaju istim funkcijama). */
export function LocationCompare({ byLocation, locations }: { byLocation: Record<number, Report>; locations: Location[] }) {
  const groups = GROUP_ORDER.filter(([k]) => k !== 'prihod')
  const data = groups.map(([k, label]) => {
    const row: Record<string, number | string> = { group: label.replace(' troškovi', '').replace(' (za razvrstavanje)', '') }
    for (const l of locations) row[l.name] = byLocation[l.id]?.groups.find((g) => g.kind === k)?.cols.cur ?? 0
    return row
  }).filter((r) => locations.some((l) => (r[l.name] as number) !== 0))
  return (
    <section className="card p-3" aria-label="Lokacije">
      <h2 className="mb-2 font-semibold">Valjevo · Vranje · Zajedničko</h2>
      <div className="mb-3 grid grid-cols-3 gap-2 text-sm">
        {locations.map((l) => (
          <div key={l.id} className="rounded-lg bg-slate-50 p-2">
            <p className="flex items-center gap-1.5 text-xs text-slate-500"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: LOCATION_COLOR[l.id] }} />{l.name}</p>
            <p className="num font-semibold">{formatRSD(byLocation[l.id]?.totals.expense.cur ?? 0)}</p>
            <p className="num text-xs text-slate-500">YTD {formatRSD(byLocation[l.id]?.totals.expense.ytd ?? 0)}</p>
          </div>
        ))}
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barGap={2}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="group" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} interval={0} />
            <YAxis tickFormatter={(v) => `${Math.round(Number(v) / 100000)}k`} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={40} />
            <Tooltip formatter={(v, name) => [`${formatRSD(Number(v))} RSD`, name]} cursor={{ fill: 'rgba(15,118,110,0.06)' }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {locations.map((l) => <Bar key={l.id} dataKey={l.name} fill={LOCATION_COLOR[l.id]} radius={[4, 4, 0, 0]} maxBarSize={22} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
