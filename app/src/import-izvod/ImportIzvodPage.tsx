import { useState } from 'react'
import { Link } from 'react-router'
import { RequireAdmin } from '../auth/RequireAuth'
import { PageHeader } from '../layout/PageHeader'
import { Spinner } from '../layout/Spinner'
import { useRefData } from '../lib/refData'
import { formatRSD } from '../lib/money'
import { formatDate } from '../lib/dates'
import { commitImport, prepareImport, type CommitSummary, type Review, type ReviewRow } from './commitImport'
import { matchesFilter, ReviewTable, type Filter } from './ReviewTable'
import { NewCardForm } from '../cards/newCard'
import { readBatch, runBatch, type BatchItem } from './batch'
import { UnconfirmedManual } from '../transactions/UnconfirmedManual'
import { unknownCards } from '../cards/cardRules'

const FILTERS: [Filter, string][] = [['svi', 'Svi'], ['novo', 'Novo'], ['spojeno', 'Spojeno'], ['razvrstavanje', 'Za razvrstavanje'], ['lokacija', 'Proveri lokaciju'], ['postoji', 'Već postoji'], ['vise', 'Više kandidata']]

export function ImportIzvodPage() {
  const ref = useRefData()
  const [review, setReview] = useState<Review | null>(null)
  const [filter, setFilter] = useState<Filter>('svi')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<CommitSummary | null>(null)
  const [checked, setChecked] = useState<{ from: string; to: string } | null>(null)
  const unknownId = ref.data?.categories.find((c) => c.name === 'Za razvrstavanje')?.id

  const [batch, setBatch] = useState<BatchItem[] | null>(null)
  const [batchDone, setBatchDone] = useState<string | null>(null)
  async function pickMany(list: FileList | null) {
    if (!list?.length) return
    if (list.length === 1) { void pick(list[0]); return }
    setBusy(true); setError(null); setReview(null); setDone(null); setBatchDone(null); setChecked(null)
    try { setBatch(await readBatch(await Promise.all([...list].map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))))) }
    catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  async function confirmBatch() {
    if (!batch) return
    setBusy(true); setError(null)
    try {
      const { newCards } = await runBatch(batch, (i, p) => setBatch((b) => (b ? b.map((x, j) => (j === i ? { ...x, ...p } : x)) : b)))
      setBatchDone(newCards.length ? `Dodate kartice sa izvoda: ${newCards.map((c) => `…${c}`).join(', ')}. Upišite vlasnike u Podešavanja → Kartice.` : '')
      void ref.reload()
      const ok = batch.filter((b) => b.from && b.to)
      if (ok.length) setChecked({ from: ok.map((b) => b.from!).sort()[0], to: ok.map((b) => b.to!).sort().at(-1)! })
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  async function pick(file: File | undefined) {
    if (!file) return
    setBatch(null); setBatchDone(null)
    setBusy(true); setError(null); setReview(null); setDone(null); setChecked(null); setFilter('svi')
    try { setReview(await prepareImport(new Uint8Array(await file.arrayBuffer()))) } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  async function confirm() {
    if (!review) return
    setBusy(true); setError(null)
    try { const period = { from: review.statement.from, to: review.statement.to }; setDone(await commitImport(review)); setReview(null); setChecked(period) } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const patch = (i: number, p: Partial<ReviewRow>) => setReview((r) => (r ? { ...r, rows: r.rows.map((row, j) => (j === i ? { ...row, ...p } : row)) } : r))
  const s = review?.statement

  return (
    <RequireAdmin>
      <PageHeader title="Uvoz izvoda" subtitle="AIK Banka, PDF (dinarski ili devizni). Izvod se čita na vašem uređaju; u bazu idu samo potvrđene stavke." />
      <div className="card mb-4 p-4">
        <label htmlFor="pdf" className="label">PDF izvod</label>
        <input id="pdf" type="file" multiple accept="application/pdf" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:py-2 file:text-brand-800"
          onChange={(e) => { void pickMany(e.target.files); e.target.value = '' }} />
        <p className="mt-2 text-xs text-slate-500">Možete izabrati i više izvoda odjednom (npr. celu godinu): uvoze se redom, po periodu.</p>
        <p className="mt-1 text-xs text-slate-500">Istorija računa iz tabele? <Link to="/uvoz/excel" className="font-medium text-brand-700 underline">Uvoz iz Excel-a (Računi.xlsx)</Link></p>
      </div>
      {busy && <Spinner />}
      {error && <p role="alert" className="card mb-4 border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {done && (
        <div role="status" className="card mb-4 border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          Uvezeno: {done.inserted} novih, {done.merged} spojeno sa postojećim, {done.skipped} preskočeno.{' '}
          <Link to="/racuni/uskladjivanje" className="font-medium underline">Usklađivanje računa</Link> · <Link to="/" className="font-medium underline">Početna</Link>
        </div>
      )}
      {checked && !busy && !review && <UnconfirmedManual from={checked.from} to={checked.to} />}
      {batch && (
        <section aria-label="Više izvoda" className="card mb-4 overflow-x-auto p-4">
          <h2 className="mb-2 font-medium">Izabrano izvoda: {batch.length}</h2>
          <table className="w-full text-sm" aria-label="Izvodi za uvoz">
            <thead className="text-left text-xs uppercase text-slate-500"><tr><th className="py-1 pr-3">Račun</th><th className="pr-3">Br.</th><th className="pr-3">Period</th><th className="pr-3 text-right">Stavki</th><th>Stanje</th></tr></thead>
            <tbody>{batch.map((b, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-1.5 pr-3">{b.currency ? (b.currency === 'RSD' ? 'Dinarski' : `Devizni (${b.currency})`) : b.name}</td>
                <td className="pr-3">{b.number ?? ''}</td>
                <td className="pr-3">{b.from ? `${formatDate(b.from)} – ${formatDate(b.to)}` : ''}</td>
                <td className="num pr-3 text-right">{b.count ?? ''}</td>
                <td className={b.state === 'greska' ? 'text-red-700' : b.state === 'uvezeno' ? 'text-emerald-800' : 'text-slate-600'}>
                  {{ ceka: 'Čeka', radi: 'Uvozi se…', uvezeno: `Uvezeno (${b.message})`, postoji: 'Već uvezen', greska: b.message }[b.state]}
                </td>
              </tr>
            ))}</tbody>
          </table>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {batch.some((b) => b.state === 'ceka') && <button type="button" className="btn-primary" disabled={busy} onClick={confirmBatch}>Uvezi sve ({batch.filter((b) => b.state === 'ceka').length})</button>}
            <span className="text-sm text-slate-500">Stavke se razvrstavaju po pravilima; one koje već postoje se preskaču. Izvod čiji se zbir ne slaže se ne uvozi.</span>
          </div>
          {batchDone !== null && !busy && (
            <p role="status" className="mt-3 text-sm text-emerald-900">
              Gotovo: uvezeno {batch.filter((b) => b.state === 'uvezeno').length}, već uvezeno {batch.filter((b) => b.state === 'postoji').length}, sa greškom {batch.filter((b) => b.state === 'greska').length}. {batchDone}
            </p>
          )}
        </section>
      )}
      {review && s && (
        <>
          <section aria-label="Izvod" className="card mb-4 grid gap-2 p-4 text-sm sm:grid-cols-4">
            <div><p className="text-slate-500">Izvod br. {s.number}</p><p className="font-medium">{s.kind === 'dinarski' ? 'Dinarski' : 'Devizni'} · {s.currency}</p></div>
            <div><p className="text-slate-500">Period</p><p className="font-medium">{formatDate(s.from)} – {formatDate(s.to)}</p></div>
            <div><p className="text-slate-500">Prethodno → novo stanje</p><p className="num font-medium">{formatRSD(s.opening)} → {formatRSD(s.closing)}</p></div>
            <div className="self-center">{review.totals.ok
              ? <span className="rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-800">Zbir ✓</span>
              : <span className="rounded-full bg-red-50 px-3 py-1 font-medium text-red-800">Zbir ✗</span>}</div>
          </section>
          {ref.data && unknownCards(review.rows).map(({ last4, count }) => (
            <section key={last4} aria-label={`Nepoznata kartica …${last4}`} className="card mb-4 border-amber-200 bg-amber-50 p-4 text-sm">
              <p className="mb-3 font-medium text-amber-900">Na izvodu je kartica …{last4} koje nema u aplikaciji ({count} {count === 1 ? 'stavka' : 'stavki'}). Dodajte je da bi se troškovi vodili po kartici.</p>
              <NewCardForm compact last4={last4} existing={ref.data!.cards.map((c) => c.last4)} locations={ref.data!.locations}
                onAdded={(c) => { void ref.reload(); setReview((r) => (r ? { ...r, rows: r.rows.map((row) => (row.t.card4 === c.last4 ? { ...row, card_id: c.id } : row)) } : r)) }} />
            </section>
          ))}
          {!review.totals.ok && (
            <p role="alert" className="card mb-4 border-red-200 bg-red-50 p-4 text-sm text-red-800">
              Zbir se ne slaže: prethodno stanje i promet daju razliku od {formatRSD(review.totals.diff)} prema novom stanju. Izvod je verovatno nepotpun ili oštećen.
            </p>
          )}
          <div className="mb-3 flex flex-wrap gap-2">
            {FILTERS.map(([f, label]) => {
              const n = review.rows.filter((r) => matchesFilter(r, f, unknownId)).length
              if (f === 'vise' && n === 0) return null
              return <button key={f} type="button" onClick={() => setFilter(f)}
                className={`rounded-full border px-3 py-1 text-sm ${filter === f ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-200 bg-white text-slate-700'}`}>{label} ({n})</button>
            })}
          </div>
          {ref.data && <ReviewTable rows={review.rows} filter={filter} currency={s.currency} categories={ref.data.categories} locations={ref.data.locations} unknownId={unknownId} onChange={patch} />}
          {review.totals.ok && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" className="btn-primary" disabled={busy} onClick={confirm}>Potvrdi uvoz</button>
              <span className="text-sm text-slate-500">Biće uvezeno {review.rows.filter((r) => r.selected && r.status !== 'postoji').length} stavki.</span>
            </div>
          )}
        </>
      )}
    </RequireAdmin>
  )
}
