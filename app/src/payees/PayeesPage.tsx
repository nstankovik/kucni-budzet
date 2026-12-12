import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { must, useAsync } from '../lib/useAsync'
import { useRefData } from '../lib/refData'
import { ErrorText, SelectField, TextField } from '../layout/Field'
import { HistoryPanel } from '../history/HistoryPanel'
import { softDelete } from '../lib/softDelete'

export type Payee = { id: number; name: string; account_number: string | null; model: string | null; reference: string | null
  payment_code: string | null; default_category_id: number | null; default_location_id: number | null; deleted_at: string | null }

const EMPTY = { name: '', account_number: '', model: '', reference: '', payment_code: '', default_category_id: '', default_location_id: '' }

export function PayeesPage() {
  const ref = useRefData()
  const list = useAsync(async () => must(await supabase.from('payees')
    .select('id, name, account_number, model, reference, payment_code, default_category_id, default_location_id, deleted_at')
    .is('deleted_at', null).order('name')) as Payee[], [])
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [history, setHistory] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  function open(p?: Payee) {
    setError(null)
    setEditing(p ? p.id : 'new')
    setForm(p ? {
      name: p.name, account_number: p.account_number ?? '', model: p.model ?? '', reference: p.reference ?? '', payment_code: p.payment_code ?? '',
      default_category_id: p.default_category_id?.toString() ?? '', default_location_id: p.default_location_id?.toString() ?? '',
    } : EMPTY)
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const row = {
      name: form.name.trim(), account_number: form.account_number || null, model: form.model || null, reference: form.reference || null,
      payment_code: form.payment_code || null,
      default_category_id: form.default_category_id ? Number(form.default_category_id) : null,
      default_location_id: form.default_location_id ? Number(form.default_location_id) : null,
    }
    const res = editing === 'new' ? await supabase.from('payees').insert(row) : await supabase.from('payees').update(row).eq('id', editing!)
    if (res.error) { setError(res.error.message); return }
    setEditing(null)
    await list.reload()
  }

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })
  const catName = (id: number | null) => ref.data?.categories.find((c) => c.id === id)?.name
  const locName = (id: number | null) => ref.data?.locations.find((l) => l.id === id)?.name

  return (
    <div className="space-y-4">
      {editing === null && <button type="button" className="btn-primary" onClick={() => open()}>Dodaj primaoca</button>}
      {editing !== null && (
        <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-2">
          <TextField label="Naziv" required value={form.name} onChange={set('name')} />
          <TextField label="Broj računa" value={form.account_number} onChange={set('account_number')} placeholder="160-0000000000000-00" />
          <TextField label="Model" value={form.model} onChange={set('model')} />
          <TextField label="Poziv na broj" value={form.reference} onChange={set('reference')} />
          <TextField label="Šifra plaćanja" value={form.payment_code} onChange={set('payment_code')} />
          <SelectField label="Kategorija" value={form.default_category_id} onChange={set('default_category_id')}>
            <option value="">—</option>
            {ref.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
          <SelectField label="Lokacija" value={form.default_location_id} onChange={set('default_location_id')}>
            <option value="">—</option>
            {ref.data?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </SelectField>
          <div className="flex items-end gap-2 sm:col-span-2">
            <button type="submit" className="btn-primary">Sačuvaj</button>
            <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>Otkaži</button>
          </div>
          <ErrorText error={error} />
        </form>
      )}
      <ul className="card divide-y divide-slate-100" aria-label="Primaoci">
        {list.data?.map((p) => (
          <li key={p.id} className="p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">{p.name}</p>
                <p className="text-xs text-slate-500">
                  {[p.account_number, catName(p.default_category_id), locName(p.default_location_id)].filter(Boolean).join(' · ') || '—'}
                </p>
              </div>
              <div className="flex gap-1">
                <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => open(p)}>Izmeni</button>
                <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setHistory(history === p.id ? null : p.id)}>Istorija</button>
                <button type="button" className="btn-danger px-3 py-1.5" onClick={async () => { try { await softDelete('payees', p.id); await list.reload() } catch (e) { setError((e as Error).message) } }}>Obriši</button>
              </div>
            </div>
            {history === p.id && <HistoryPanel table="payees" rowId={p.id} onClose={() => setHistory(null)} />}
          </li>
        ))}
      </ul>
    </div>
  )
}
