import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatRSD } from '../lib/money'
import { AXIS, GRID, GROUP_COLOR } from './theme'
import { GROUP_ORDER, passes, type ReportLine } from './report'
import type { Filters } from './filters'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec']
const compact = (para: number) => `${Math.round(para / 100000).toLocaleString('sr-Latn-RS')}k`

export function TrendChart({ expense, income, kindOf, filters, refDate, showIncome }: {
  expense: ReportLine[]; income: ReportLine[]; kindOf: (id: number | null) => string; filters: Filters; refDate: Date; showIncome: boolean
}) {
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(refDate.getFullYear(), refDate.getMonth() - 11 + i, 1); return { key: d.toLocaleDateString('sv-SE').slice(0, 7), label: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` } })
  const groups = GROUP_ORDER.filter(([k]) => k !== 'prihod')
  const data = months.map((m) => {
    const row: Record<string, number | string> = { month: m.label }
    for (const [k] of groups) row[k] = 0
    row.prihod = 0
    for (const l of expense) if (l.day.startsWith(m.key) && passes(l, filters, kindOf)) { const k = kindOf(l.category_id); if (k in row) row[k] = (row[k] as number) - l.amount }
    for (const l of income) if (l.day.startsWith(m.key) && passes(l, filters, kindOf)) row.prihod = (row.prihod as number) + l.amount
    return row
  })
  const visible = groups.filter(([k]) => data.some((d) => (d[k] as number) !== 0))
  return (
    <section className="card p-3" aria-label="Trend 12 meseci">
      <h2 className="mb-2 font-semibold">Trend 12 meseci</h2>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="month" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} />
            <YAxis tickFormatter={compact} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={44} />
            <Tooltip formatter={(v, name) => [`${formatRSD(Number(v))} RSD`, name]} cursor={{ fill: 'rgba(15,118,110,0.06)' }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {visible.map(([k, label]) => <Bar key={k} dataKey={k} name={label} stackId="r" fill={GROUP_COLOR[k]} stroke="#ffffff" strokeWidth={1} maxBarSize={28} />)}
            {showIncome && <Line dataKey="prihod" name="Prihodi" type="monotone" stroke="#0f172a" strokeWidth={2} dot={{ r: 3 }} />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
