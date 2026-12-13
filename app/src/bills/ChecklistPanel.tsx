import { useMemo, useState, type FormEvent } from 'react'
import { useAsync } from '../lib/useAsync'
import { useRefData } from '../lib/refData'
import { formatRSD, parseAmount } from '../lib/money'
import { formatDate } from '../lib/dates'
import { ErrorText, SelectField, TextField } from '../layout/Field'
import { useAuth } from '../auth/AuthProvider'
import { checklistRows, type ChecklistRow, type RowState } from './checklist'
import { addItem, exportChecklist, listItems, loadMonth, removeItem, saveRow } from './checklistApi'

const STATE: Record<RowState, { label: string; cls: string; mark: string }> = {
  placeno: { label: 'Plaćeno', cls: 'bg-emerald-50 text-emerald-800', mark: '✓' },
  delimicno: { label: 'Delimično', cls: 'bg-orange-50 text-orange-800', mark: '◐' },
  duguje: { label: 'Duguje', cls: 'bg-amber-50 text-amber-800', mark: '!' },
  sa_izvoda: { label: 'Na izvodu', cls: 'bg-sky-50 text-sky-800', mark: '✓' },
  prazno: { label: 'Nije uneto', cls: 'bg-slate-100 text-slate-600', mark: '○' },
}
const toInput = (p: number | null) => (p == null ? '' : formatRSD(p))
function readAmount(s: string): number | null { const t = s.trim(); return t ? parseAmount(t).para : null }

function Row({ row, month, isAdmin, onSaved, onRemove }: { row: ChecklistRow; month: string; isAdmin: boolean; onSaved: () => void; onRemove: () => void }) {
  const [paid, setPaid] = useState(toInput(row.paid))
  const [due, setDue] = useState(toInput(row.due))
  const [date, setDate] = useState(row.date ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = paid !== toInput(row.paid) || due !== toInput(row.due) || date !== (row.date ?? '')
  const s = STATE[row.state]
  async function save(v?: { paid: number | null; due: number | null; date: string | null }) {
    setBusy(true); setError(null)
    try { await saveRow(row, month, v ?? { paid: readAmount(paid), due: readAmount(due), date: date || null }, isAdmin); onSaved() }
    catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <li className="card p-3" aria-label={row.item.name}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium"><span aria-hidden className="mr-2 inline-block w-4 text-center">{s.mark}</span>{row.item.name}</p>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>
          {isAdmin && <button type="button" className="text-xs text-slate-500 hover:text-red-700" onClick={onRemove} aria-label={`Obriši red ${row.item.name}`}>Obriši red</button>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <TextField label="Plaćen iznos" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} />
        <TextField label="Dugovanje" inputMode="decimal" value={due} onChange={(e) => setDue(e.target.value)} />
        <TextField label="Datum" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <button type="button" className="btn-primary" disabled={!dirty || busy} onClick={() => void save()}>Sačuvaj</button>
      </div>
      {row.statement && row.state === 'sa_izvoda' && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-sky-900">
          Na izvodu: <span className="num font-medium">{formatRSD(row.statement.para)} RSD</span> ({formatDate(row.statement.date)})
          <button type="button" className="btn-ghost px-2 py-1 text-xs" disabled={busy}
            onClick={() => void save({ paid: row.statement!.para, due: readAmount(due) ?? row.statement!.para, date: row.statement!.date })}>Prenesi u ček listu</button>
        </p>
      )}
      {row.bill && row.statement && <p className="mt-2 text-xs text-slate-500">Povezano sa izvodom: {formatRSD(row.statement.para)} RSD, {formatDate(row.statement.date)}</p>}
      <ErrorText error={error} />
    </li>
  )
}

export function ChecklistPanel({ month, onMonth }: { month: string; onMonth: (m: string) => void }) {
  const ref = useRefData()
  const { isAdmin } = useAuth()
  const [loc, setLoc] = useState(1)
  const items = useAsync(listItems, [])
  const data = useAsync(() => loadMonth(loc, month), [loc, month])
  const [error, setError] = useState<string | null>(null)
  const [nf, setNf] = useState({ name: '', category: '' })
  const rows = useMemo(() => (items.data && data.data ? checklistRows(items.data, data.data.bills, data.data.txs, loc, month) : []), [items.data, data.data, loc, month])
  const done = rows.filter((r) => r.state === 'placeno' || r.state === 'sa_izvoda').length
  const paidTotal = rows.reduce((s, r) => s + (r.paid ?? (r.state === 'sa_izvoda' ? r.statement!.para : 0)), 0)
  const dueTotal = rows.reduce((s, r) => s + Math.max(0, (r.due ?? 0) - (r.paid ?? 0)), 0)
  const reload = () => { void data.reload() }

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!nf.name.trim() || !nf.category) { setError('Upišite naziv i izaberite kategoriju.'); return }
    try { await addItem(loc, nf.name, Number(nf.category), (rows.at(-1)?.item.sort ?? 0) + 1); setNf({ name: '', category: '' }); setError(null); await items.reload() }
    catch (err) { setError((err as Error).message) }
  }
  async function remove(r: ChecklistRow) {
    try { await removeItem(r.item.id); await items.reload() } catch (err) { setError((err as Error).message) }
  }

  return (
    <section aria-label="Ček lista">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div role="tablist" aria-label="Lokacija" className="inline-flex rounded-lg border border-slate-200 p-0.5">
          {ref.data?.locations.filter((l) => l.id !== 3).map((l) => (
            <button key={l.id} type="button" role="tab" aria-selected={loc === l.id} onClick={() => setLoc(l.id)}
              className={`rounded-md px-4 py-1.5 text-sm ${loc === l.id ? 'bg-brand-600 text-white' : 'text-slate-600'}`}>{l.name}</button>
          ))}
        </div>
        <div className="w-44"><TextField label="Mesec" type="month" value={month} onChange={(e) => e.target.value && onMonth(e.target.value)} /></div>
        <button type="button" className="btn-ghost ml-auto" disabled={!items.data || !ref.data}
          onClick={() => void exportChecklist(items.data!, ref.data!.locations, Number(month.slice(0, 4)))}>Izvoz u Excel ({month.slice(0, 4)})</button>
      </div>
      <p role="status" className="mb-3 text-sm text-slate-600">
        Plaćeno {done} od {rows.length} · plaćeno <span className="num">{formatRSD(paidTotal)}</span> RSD · duguje <span className="num">{formatRSD(dueTotal)}</span> RSD
      </p>
      <ErrorText error={error ?? items.error ?? data.error} />
      <ul className="space-y-2" aria-label="Stavke ček liste">
        {rows.map((r) => <Row key={`${r.item.id}-${month}-${r.bill?.id ?? 'n'}-${r.paid}-${r.due}-${r.date}`} row={r} month={month} isAdmin={isAdmin} onSaved={reload} onRemove={() => void remove(r)} />)}
      </ul>
      {isAdmin && (
        <form onSubmit={add} aria-label="Dodaj red" className="card mt-4 grid gap-3 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <TextField label="Naziv stavke" value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} placeholder="npr. Grejanje" />
          <SelectField label="Kategorija" value={nf.category} onChange={(e) => setNf({ ...nf, category: e.target.value })}>
            <option value="">—</option>
            {ref.data?.categories.filter((c) => !['prihod', 'interni'].includes(c.kind)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
          <button type="submit" className="btn-primary">Dodaj red</button>
        </form>
      )}
    </section>
  )
}
