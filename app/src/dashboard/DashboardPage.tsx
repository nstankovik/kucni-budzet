import { useMemo, useState } from 'react'
import { useParamSetter } from '../lib/useParamSetter'
import { useAuth } from '../auth/AuthProvider'
import { useAsync } from '../lib/useAsync'
import { useRefData } from '../lib/refData'
import { formatDate, isoDate, period } from '../lib/dates'
import { cardLabel } from '../lib/labels'
import { PageHeader } from '../layout/PageHeader'
import { SelectField, TextField, ErrorText } from '../layout/Field'
import { Spinner } from '../layout/Spinner'
import { buildReport, passes } from './report'
import { filtersFromParams, PAY_KINDS } from './filters'
import { loadDashboard } from './data'
import { Kpi } from './Kpi'
import { ReportTable, type Pick_ } from './ReportTable'
import { ReportDetail } from './ReportDetail'
import { detailLines } from './detailLines'
import { TrendChart } from './TrendChart'
import { LocationCompare } from './LocationCompare'
import { CardBreakdown } from './CardBreakdown'
import { Matrix } from './Matrix'
import { HiddenCosts } from './HiddenCosts'
import { DataStatus } from './DataStatus'
import { exportXlsx } from './exportXlsx'
import { buildMonthly } from './monthly'
import { MonthlyTable } from './MonthlyTable'
import { AccountBalances } from './AccountBalances'
import { activeCards } from './activeCards'

/** Iznos u dinarima bez decimala, za kratke napomene ispod pokazatelja. */
const rsd0 = (para: number) => (para / 100).toLocaleString('sr-Latn-RS', { maximumFractionDigits: 0 })

export function DashboardPage() {
  const [params, setParam] = useParamSetter()
  const { isAdmin } = useAuth()
  const ref = useRefData()
  const today = useMemo(() => new Date(), [])
  const f = filtersFromParams(params, isoDate(today))
  const refDate = new Date(`${f.ref}T12:00:00`)
  // Izveštaj važi zaključno sa izabranim danom („Do dana“), a najkasnije danas.
  const asOf = refDate < today ? refDate : today
  const year = refDate.getFullYear()
  const end = isoDate(period('YTD', refDate, new Date(year, 11, 31)).to)
  const data = useAsync(() => loadDashboard(`${year - 1}-01-01`, end, isAdmin), [year, end, isAdmin])


  const computed = useMemo(() => {
    if (!data.data || !ref.data) return null
    const cats = ref.data.categories
    const kindOf = (id: number | null) => cats.find((c) => c.id === id)?.kind ?? 'ostalo'
    const report = buildReport(data.data.expense, data.data.income, cats, f, asOf, { incomeVisible: isAdmin })
    const byLocation = Object.fromEntries(ref.data.locations.map((l) => [l.id, buildReport(data.data!.expense, [], cats, { ...f, location: l.id }, asOf, { incomeVisible: false })]))
    const kindOnly = data.data.expense.filter((l) => passes(l, { ...f, location: undefined, card: undefined }, kindOf))
    const cur = report.periods.cur, ytd = report.periods.ytd
    const inRange = (d: string, p: typeof cur) => d >= isoDate(p.from) && d <= isoDate(p.to)
    const fxRows = data.data.fx.filter((x) => (!f.location || x.location_id === f.location) && (!f.card || x.card_id === f.card))
    const fx = isAdmin ? { cur: fxRows.filter((x) => inRange(x.day, cur)).reduce((s, x) => s + x.para, 0), ytd: fxRows.filter((x) => inRange(x.day, ytd)).reduce((s, x) => s + x.para, 0) } : null
    const filtered = data.data.expense.filter((l) => passes(l, f, kindOf))
    const incomeFiltered = data.data.income.filter((l) => passes(l, f, kindOf))
    const unsortedId = cats.find((c) => c.name === 'Za razvrstavanje')?.id
    const unsorted = filtered.filter((l) => l.category_id === unsortedId && inRange(l.day, cur)).length
    const unknown = report.groups.filter((g) => g.kind === 'gotovina' || g.kind === 'ostalo').reduce((s, g) => s + g.cols.cur, 0)
    const monthly = buildMonthly(data.data.expense, isAdmin ? data.data.income : [], kindOf, f, year, refDate)
    return { report, byLocation, kindOf, kindOnly, fx, filtered, incomeFiltered, unsorted, unknown, monthly }
  }, [data.data, ref.data, f.period, f.ref, f.location, f.card, f.kind, isAdmin, today, asOf])

  const [pick, setPick] = useState<Pick_ | null>(null)
  // Samo kartice sa potrošnjom u izabranom periodu (izabrana kartica ostaje u filteru).
  const cards = useMemo(() => {
    if (!ref.data || !data.data || !computed) return ref.data?.cards ?? []
    // Potrošnja u izabranom periodu, uz filtere lokacije i načina plaćanja (bez filtera kartice).
    const lines = data.data.expense.filter((l) => passes(l, { ...f, card: undefined }, computed.kindOf))
    return activeCards(ref.data.cards, lines, computed.report.periods.cur, f.card)
  }, [ref.data, data.data, computed, f.card])
  const P = f.period === 'QTD' ? 'QTD' : f.period
  return (
    <>
      <PageHeader title="Početna" subtitle="Finansijski izveštaj domaćinstva" actions={computed && (
        <button type="button" className="btn-ghost" onClick={() => exportXlsx(computed.report, `izvestaj-${f.period}-${f.ref}.xlsx`)}>Izvoz u Excel</button>
      )} />
      <div className="card mb-4 grid grid-cols-2 gap-3 p-3 md:grid-cols-6">
        <div className="col-span-2 md:col-span-1">
          <span className="label">Period</span>
          <div role="radiogroup" aria-label="Period" className="flex rounded-lg bg-slate-100 p-0.5 text-sm">
            {(['MTD', 'QTD', 'YTD'] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={f.period === k} onClick={() => setParam('period', k)}
                className={`flex-1 rounded-md px-2 py-1.5 ${f.period === k ? 'bg-white font-medium shadow-sm' : 'text-slate-600'}`}>{k}</button>
            ))}
          </div>
        </div>
        <TextField label="Do dana" type="date" value={f.ref} onChange={(e) => e.target.value && setParam('ref', e.target.value)} />
        <SelectField label="Lokacija" value={f.location ?? ''} onChange={(e) => setParam('lokacija', e.target.value)}>
          <option value="">Sve</option>{ref.data?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </SelectField>
        <SelectField label="Kartica" value={f.card ?? ''} onChange={(e) => setParam('kartica', e.target.value)}>
          <option value="">Sve</option>{cards.map((c) => <option key={c.id} value={c.id}>{cardLabel(c)}</option>)}
        </SelectField>
        <SelectField label="Način plaćanja" value={f.kind ?? ''} onChange={(e) => setParam('nacin', e.target.value)}>
          <option value="">Svi</option>{Object.entries(PAY_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </SelectField>
      </div>
      <ErrorText error={data.error} />
      {(!computed || data.loading) && <Spinner />}
      {computed && !data.loading && ref.data && data.data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {isAdmin && <Kpi name="Prihodi" value={computed.report.totals.income.cur} note={`${P} SPLY ${rsd0(computed.report.totals.income.py)}`} pct={computed.report.totals.income.deltaPct} goodWhenUp />}
            <Kpi name="Rashodi" value={computed.report.totals.expense.cur} note={`${P} SPLY ${rsd0(computed.report.totals.expense.py)}${P === 'YTD' ? '' : ` · YTD ${rsd0(computed.report.totals.expense.ytd)}`}`} pct={computed.report.totals.expense.deltaPct} />
            {isAdmin && <Kpi name="Rezultat" value={computed.report.totals.result.cur} note={`${P} SPLY ${rsd0(computed.report.totals.result.py)} · prihodi − rashodi`} pct={computed.report.totals.result.deltaPct} goodWhenUp />}
            {isAdmin && <Kpi name="Stopa štednje" value={computed.report.totals.savingsRate.cur === null ? '—' : `${computed.report.totals.savingsRate.cur.toLocaleString('sr-Latn-RS')} %`} unit="" note={`YTD ${computed.report.totals.savingsRate.ytd?.toLocaleString('sr-Latn-RS') ?? '—'} %`} />}
            <Kpi name="Nepoznata potrošnja" value={computed.report.totals.expense.cur ? `${Math.round((computed.unknown / computed.report.totals.expense.cur) * 100)} %` : '—'} unit="" note="gotovina, čekovi, za razvrstavanje" />
            <Kpi name="Neplaćeni računi" value={data.data.unpaid.para} note={`${data.data.unpaid.count} računa`} />
          </div>
          {isAdmin && <AccountBalances key={isoDate(asOf)} initialDay={isoDate(asOf)} />}
          {pick && ref.data && (() => {
            const d = detailLines({ expense: computed.filtered, income: computed.incomeFiltered }, pick, pick.period, computed.kindOf)
            return <ReportDetail title={pick.name} subtitle={`${pick.label}, ${formatDate(isoDate(pick.period.from))} – ${formatDate(isoDate(pick.period.to))}`}
              lines={d.lines} total={d.total} income={d.income} href={pick.href} categories={ref.data.categories} locations={ref.data.locations} cards={ref.data.cards} onClose={() => setPick(null)} />
          })()}
          <ReportTable report={computed.report} filters={f} onPick={setPick} />
          <MonthlyTable rows={computed.monthly} year={year} showIncome={isAdmin} />
          <div className="grid gap-4 xl:grid-cols-2">
            <TrendChart expense={data.data.expense} income={data.data.income} kindOf={computed.kindOf} filters={f} refDate={refDate} showIncome={isAdmin} />
            <LocationCompare byLocation={computed.byLocation} locations={ref.data.locations} />
          </div>
          <CardBreakdown lines={computed.filtered} cards={cards} categories={ref.data.categories} cur={computed.report.periods.cur} />
          <Matrix byLocation={computed.byLocation} locations={ref.data.locations} lines={computed.kindOnly} cards={cards} cur={computed.report.periods.cur} />
          <div className="grid gap-4 md:grid-cols-2">
            <HiddenCosts report={computed.report} fx={computed.fx} />
            <DataStatus ytd={computed.report.periods.ytd} today={asOf} coverage={data.data.coverage} unsorted={computed.unsorted} outstandingCheques={data.data.outstandingCheques} />
          </div>
        </div>
      )}
    </>
  )
}
