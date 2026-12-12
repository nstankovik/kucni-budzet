import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { RequireAdmin } from '../auth/RequireAuth'
import { PageHeader } from '../layout/PageHeader'
import { Spinner } from '../layout/Spinner'
import { formatRSD } from '../lib/money'
import { formatMonth } from '../lib/dates'
import { parseRacuniXlsx, type ExcelBill } from './parseRacuniXlsx'
import { commitExcel, noteFor, type ExcelSummary } from './commitExcel'

async function readWorkbook(file: File) {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { cellDates: true })
  return Object.fromEntries(wb.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: true, defval: null })]))
}

const LOC = { 1: 'Valjevo', 2: 'Vranje' } as Record<number, string>
const fmt = (b: ExcelBill, para: number | null) => (para == null ? '—' : b.currency === 'EUR' ? `${(para / 100).toLocaleString('sr-RS', { minimumFractionDigits: 2 })} EUR` : formatRSD(para))
const validRate = (v: string | undefined) => !!v && Number(v.replace(',', '.')) > 0

export function ImportExcelPage() {
  const [bills, setBills] = useState<ExcelBill[] | null>(null)
  const [rates, setRates] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<ExcelSummary | null>(null)

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true); setError(null); setBills(null); setDone(null); setRates({})
    try {
      const parsed = parseRacuniXlsx(await readWorkbook(file))
      if (!parsed.length) throw new Error('U fajlu nisu pronađeni računi. Očekuju se listovi „Računi Valjevo“ i „Računi Vranje“ sa zaglavljem „Mesec“.')
      setBills(parsed)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  async function confirm() {
    if (!bills) return
    setBusy(true); setError(null)
    try { setDone(await commitExcel(bills, rates)); setBills(null) } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const groups = useMemo(() => {
    const m = new Map<string, { loc: string; year: string; count: number; para: number }>()
    for (const b of bills ?? []) {
      if (b.currency !== 'RSD') continue
      const k = `${b.location_id}|${b.period.slice(0, 4)}`
      const g = m.get(k) ?? { loc: LOC[b.location_id], year: b.period.slice(0, 4), count: 0, para: 0 }
      g.count++; g.para += b.amount_paid ?? 0; m.set(k, g)
    }
    return [...m.values()].sort((a, b) => a.loc.localeCompare(b.loc) || a.year.localeCompare(b.year))
  }, [bills])
  const indexed = (bills ?? []).map((b, i) => ({ b, i }))
  const eur = indexed.filter(({ b }) => b.currency === 'EUR')
  const flagged = indexed.filter(({ b }) => b.currency === 'RSD' && b.flags.length)
  const missingRates = eur.filter(({ i }) => !validRate(rates[i])).length

  return (
    <RequireAdmin>
      <PageHeader title="Uvoz računa iz Excel-a" subtitle="Jednokratni uvoz istorije iz Računi.xlsx. Fajl se čita na vašem uređaju i ne menja se; u bazu idu samo potvrđeni računi." />
      <div className="card mb-4 p-4">
        <label htmlFor="xlsx" className="label">Excel fajl</label>
        <input id="xlsx" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:py-2 file:text-brand-800"
          onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {busy && <Spinner />}
      {error && <p role="alert" className="card mb-4 border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {done && (
        <div role="status" className="card mb-4 border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          Uvezeno: {done.inserted} računa, {done.linked} povezano sa uplatama sa izvoda, {done.skipped} već postoji.{' '}
          <Link to="/racuni/uskladjivanje" className="font-medium underline">Usklađivanje računa</Link> · <Link to="/racuni" className="font-medium underline">Računi</Link>
        </div>
      )}
      {bills && (
        <>
          <section aria-label="Pregled po godini" className="card mb-4 overflow-x-auto p-4">
            <table className="w-full text-sm">
              <caption className="mb-2 text-left font-medium">Računi u dinarima po lokaciji i godini</caption>
              <thead><tr className="text-left text-slate-500"><th className="py-1 pr-4 font-normal">Lokacija</th><th className="pr-4 font-normal">Godina</th><th className="pr-4 text-right font-normal">Računa</th><th className="text-right font-normal">Plaćeno</th></tr></thead>
              <tbody>{groups.map((g) => (
                <tr key={g.loc + g.year} className="border-t border-slate-100"><td className="py-1.5 pr-4">{g.loc}</td><td className="pr-4">{g.year}</td><td className="num pr-4 text-right">{g.count}</td><td className="num text-right">{formatRSD(g.para)}</td></tr>
              ))}</tbody>
            </table>
          </section>
          {eur.length > 0 && (
            <section aria-label="Računi u evrima" className="card mb-4 p-4 text-sm">
              <h2 className="mb-1 font-medium">Računi u evrima</h2>
              <p className="mb-3 text-slate-500">Unesite kurs (dinara za 1 EUR) za svaki red, da bi se iznos računao u dinarima.</p>
              <ul className="space-y-2">{eur.map(({ b, i }) => (
                <li key={i} className="flex flex-wrap items-center gap-3">
                  <span className="min-w-48 flex-1">{b.utility} · {LOC[b.location_id]} · {formatMonth(b.period)} · <span className="num">{fmt(b, b.amount_paid)}</span></span>
                  <label className="flex items-center gap-2"><span>Kurs</span>
                    <input inputMode="decimal" className="input w-28" aria-label={`Kurs za ${b.utility} ${formatMonth(b.period)}`} value={rates[i] ?? ''} onChange={(e) => setRates((r) => ({ ...r, [i]: e.target.value }))} />
                  </label>
                </li>
              ))}</ul>
            </section>
          )}
          {flagged.length > 0 && (
            <section aria-label="Za proveru" className="card mb-4 p-4 text-sm">
              <h2 className="mb-2 font-medium">Za proveru ({flagged.length})</h2>
              <ul className="space-y-1">{flagged.map(({ b, i }) => (
                <li key={i} className="flex justify-between gap-3"><span>{LOC[b.location_id]} · {formatMonth(b.period)} · {noteFor(b).replace(/^Excel · /, '')}</span><span className="num">{fmt(b, b.amount_paid)}</span></li>
              ))}</ul>
            </section>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary" disabled={busy || missingRates > 0} onClick={confirm}>Potvrdi uvoz</button>
            <span className="text-sm text-slate-500">{missingRates > 0 ? `Nedostaje kurs za ${missingRates} ${missingRates === 1 ? 'račun' : 'računa'} u evrima.` : `Biće uvezeno najviše ${bills.length} računa; već uvezeni se preskaču.`}</span>
          </div>
        </>
      )}
    </RequireAdmin>
  )
}
