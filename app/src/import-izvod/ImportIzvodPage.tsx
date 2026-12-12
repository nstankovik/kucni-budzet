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
import { unknownCards } from '../cards/cardRules'

const FILTERS: [Filter, string][] = [['svi', 'Svi'], ['novo', 'Novo'], ['spojeno', 'Spojeno'], ['razvrstavanje', 'Za razvrstavanje'], ['lokacija', 'Proveri lokaciju'], ['postoji', 'Već postoji'], ['vise', 'Više kandidata']]

export function ImportIzvodPage() {
  const ref = useRefData()
  const [review, setReview] = useState<Review | null>(null)
  const [filter, setFilter] = useState<Filter>('svi')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<CommitSummary | null>(null)
  const unknownId = ref.data?.categories.find((c) => c.name === 'Za razvrstavanje')?.id

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true); setError(null); setReview(null); setDone(null); setFilter('svi')
    try { setReview(await prepareImport(new Uint8Array(await file.arrayBuffer()))) } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  async function confirm() {
    if (!review) return
    setBusy(true); setError(null)
    try { setDone(await commitImport(review)); setReview(null) } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const patch = (i: number, p: Partial<ReviewRow>) => setReview((r) => (r ? { ...r, rows: r.rows.map((row, j) => (j === i ? { ...row, ...p } : row)) } : r))
  const s = review?.statement

  return (
    <RequireAdmin>
      <PageHeader title="Uvoz izvoda" subtitle="AIK Banka, PDF (dinarski ili devizni). Izvod se čita na vašem uređaju; u bazu idu samo potvrđene stavke." />
      <div className="card mb-4 p-4">
        <label htmlFor="pdf" className="label">PDF izvod</label>
        <input id="pdf" type="file" accept="application/pdf" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:py-2 file:text-brand-800"
          onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
        <p className="mt-3 text-xs text-slate-500">Istorija računa iz tabele? <Link to="/uvoz/excel" className="font-medium text-brand-700 underline">Uvoz iz Excel-a (Računi.xlsx)</Link></p>
      </div>
      {busy && <Spinner />}
      {error && <p role="alert" className="card mb-4 border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {done && (
        <div role="status" className="card mb-4 border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          Uvezeno: {done.inserted} novih, {done.merged} spojeno sa postojećim, {done.skipped} preskočeno.{' '}
          <Link to="/racuni/uskladjivanje" className="font-medium underline">Usklađivanje računa</Link> · <Link to="/" className="font-medium underline">Početna</Link>
        </div>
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
