import { useMemo, useState } from 'react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts'
import { supabase } from '../lib/supabase'
import { must, useAsync } from '../lib/useAsync'
import { formatRSD, toPara } from '../lib/money'
import { formatDate, isoDate } from '../lib/dates'
import { TextField } from '../layout/Field'
import { balanceAt, dailyBalances, rateAt, type BookedLine, type StatementInfo } from './balance'
import { AXIS, GRID, SERIES } from './theme'

type Account = { id: number; number: string; currency: string; label: string }

/** Svi izvodi i sve njihove stavke (i obrisane: banka ih je knjižila). Samo za administratora. */
async function loadBalances() {
  const [accounts, statements] = await Promise.all([
    supabase.from('bank_accounts').select('id, number, currency, label').order('currency', { ascending: false }).then(must),
    supabase.from('statements').select('id, bank_account_id, number, period_from, period_to, opening, closing').then(must),
  ])
  const lines: (BookedLine & { rsd: number })[] = []
  for (let a = 0; ; a += 1000) {
    const page = must(await supabase.from('transactions').select('id, statement_id, booked_on, amount, amount_rsd').not('statement_id', 'is', null).order('id').range(a, a + 999)) as { statement_id: number; booked_on: string; amount: string; amount_rsd: string }[]
    lines.push(...page.map((t) => ({ statement_id: t.statement_id, day: t.booked_on, para: toPara(t.amount), rsd: toPara(t.amount_rsd) })))
    if (page.length < 1000) break
  }
  return {
    accounts: accounts as Account[],
    statements: (statements as { id: number; bank_account_id: number; number: number; period_from: string; period_to: string; opening: string; closing: string }[])
      .map((s): StatementInfo => ({ id: s.id, account_id: s.bank_account_id, number: s.number, from: s.period_from, to: s.period_to, opening: toPara(s.opening), closing: toPara(s.closing) })),
    lines,
  }
}

const money = (para: number, cur: string) => `${formatRSD(para)} ${cur}`
const tail = (n: string) => `…${n.replace(/\D/g, '').slice(-6, -2)}`

export function AccountBalances({ initialDay }: { initialDay: string }) {
  const data = useAsync(loadBalances, [])
  const [day, setDay] = useState(initialDay)
  const view = useMemo(() => {
    if (!data.data) return []
    const { accounts, statements, lines } = data.data
    const yearStart = `${day.slice(0, 4)}-01-01`
    return accounts.map((a, i) => {
      const b = balanceAt(statements, lines, a.id, day)
      const ids = statements.filter((s) => s.account_id === a.id).map((s) => s.id)
      const rate = a.currency !== 'RSD' ? rateAt(lines, ids, day) : null
      return { a, b, rate, color: SERIES[i % SERIES.length], series: dailyBalances(statements, lines, a.id, yearStart, day).map((x) => ({ day: x.day, v: x.para / 100 })) }
    })
  }, [data.data, day])

  return (
    <section className="card p-3" aria-label="Stanje računa">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-semibold">Stanje računa</h2>
          <p className="text-xs text-slate-500">Na kraju izabranog dana, prema uvezenim izvodima.</p>
        </div>
        <div className="w-44"><TextField label="Stanje na dan" type="date" value={day} max={isoDate(new Date())} onChange={(e) => e.target.value && setDay(e.target.value)} /></div>
      </div>
      {data.error && <p role="alert" className="text-sm text-red-700">{data.error}</p>}
      {data.data && !data.data.accounts.length && <p className="text-sm text-slate-500">Nema unetih računa.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {view.map(({ a, b, rate, color, series }) => (
          <div key={a.id} role="group" aria-label={a.label} className="rounded-lg border border-slate-100 p-3">
            <p className="text-sm text-slate-600"><span aria-hidden className="mr-1.5 inline-block size-2 rounded-full" style={{ background: color }} />{a.label} <span className="text-slate-400">{tail(a.number)}</span></p>
            <p className="num mt-1 text-2xl font-semibold">{b.para == null ? '—' : money(b.para, a.currency)}</p>
            {rate != null && b.para != null && <p className="num text-xs text-slate-500">≈ {money(Math.round(b.para * rate), 'RSD')} (kurs {rate.toLocaleString('sr-Latn-RS', { maximumFractionDigits: 4 })})</p>}
            <p className={`mt-1 text-xs ${b.status === 'nepotpun' ? 'text-amber-700' : 'text-slate-500'}`}>
              {b.status === 'izvod' && `Prema izvodu br. ${b.statementNumber}.`}
              {b.status === 'posle' && `Poslednje poznato stanje, sa izvoda br. ${b.statementNumber} od ${formatDate(b.asOf)}. Za kasnije promene uvezite novi izvod.`}
              {b.status === 'pre' && 'Za ovaj dan nema uvezenog izvoda.'}
              {b.status === 'nepotpun' && `Izvod br. ${b.statementNumber} nije uvezen u celosti (razlika ${money(b.diff!, a.currency)}); stanje može biti netačno. Ponovo uvezite izvod sa svim stavkama.`}
            </p>
            {series.length > 1 && (
              <div className="mt-2 h-28" aria-hidden>
                <ResponsiveContainer>
                  <LineChart data={series} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis dataKey="day" tick={{ fill: AXIS, fontSize: 10 }} tickFormatter={(d: string) => `${d.slice(8)}.${d.slice(5, 7)}.`} minTickGap={40} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: AXIS, fontSize: 10 }} width={48} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
                    <Tooltip formatter={(v) => money(Math.round(Number(v) * 100), a.currency)} labelFormatter={(d) => formatDate(String(d))} />
                    <Line type="stepAfter" dataKey="v" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
