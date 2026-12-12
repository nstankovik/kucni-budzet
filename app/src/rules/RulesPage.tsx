import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { must, useAsync } from '../lib/useAsync'
import { useRefData } from '../lib/refData'
import { ErrorText, SelectField, TextField } from '../layout/Field'
import { HistoryPanel } from '../history/HistoryPanel'
import { softDelete } from '../lib/softDelete'

export type Rule = { id: number; pattern: string; merchant: string | null; category_id: number | null; location_id: number | null; priority: number; source: string }

export const loadRules = async () => must(await supabase.from('rules')
  .select('id, pattern, merchant, category_id, location_id, priority, source').is('deleted_at', null)
  .order('priority').order('id', { ascending: false })) as Rule[]

export function RulesPage() {
  const ref = useRefData()
  const list = useAsync(loadRules, [])
  const [adding, setAdding] = useState(false)
  const [history, setHistory] = useState<number | null>(null)
  const [form, setForm] = useState({ pattern: '', merchant: '', category_id: '', location_id: '', priority: '2' })
  const [error, setError] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    try { new RegExp(form.pattern) } catch { setError('Obrazac nije ispravan regularni izraz.'); return }
    const { error: err } = await supabase.from('rules').insert({
      pattern: form.pattern, merchant: form.merchant || null, priority: Number(form.priority), source: 'user',
      category_id: form.category_id ? Number(form.category_id) : null, location_id: form.location_id ? Number(form.location_id) : null,
    })
    if (err) { setError(err.message); return }
    setAdding(false); setForm({ pattern: '', merchant: '', category_id: '', location_id: '', priority: '2' }); await list.reload()
  }

  return (
    <div className="space-y-4">
      {!adding && <button type="button" className="btn-primary" onClick={() => setAdding(true)}>Dodaj pravilo</button>}
      {adding && (
        <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-2">
          <TextField label="Obrazac" required value={form.pattern} onChange={(e) => setForm({ ...form, pattern: e.target.value })} placeholder="npr. MESARA SLAVIJA" />
          <TextField label="Naziv prodavca" value={form.merchant} onChange={(e) => setForm({ ...form, merchant: e.target.value })} />
          <SelectField label="Kategorija" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
            <option value="">—</option>
            {ref.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
          <SelectField label="Lokacija" value={form.location_id} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
            <option value="">—</option>
            {ref.data?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </SelectField>
          <TextField label="Prioritet" type="number" min={1} max={9} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} />
          <div className="flex items-end gap-2">
            <button type="submit" className="btn-primary">Sačuvaj</button>
            <button type="button" className="btn-ghost" onClick={() => setAdding(false)}>Otkaži</button>
          </div>
          <ErrorText error={error} />
        </form>
      )}
      <ul className="card divide-y divide-slate-100" aria-label="Pravila">
        {list.data?.map((r) => (
          <li key={r.id} className="p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{r.pattern}</code>
                <span className="ml-2 text-slate-600">
                  → {ref.data?.categories.find((c) => c.id === r.category_id)?.name ?? '—'}
                  {r.location_id ? ` · ${ref.data?.locations.find((l) => l.id === r.location_id)?.name}` : ''}
                  {r.merchant ? ` · „${r.merchant}“` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs ${r.source === 'user' ? 'bg-brand-50 text-brand-800' : 'bg-slate-100 text-slate-600'}`}>
                  P{r.priority} · {r.source === 'user' ? 'moje' : 'početno'}
                </span>
                <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setHistory(history === r.id ? null : r.id)}>Istorija</button>
                <button type="button" className="btn-danger px-3 py-1.5" onClick={async () => { try { await softDelete('rules', r.id); await list.reload() } catch (e) { setError((e as Error).message) } }}>Obriši</button>
              </div>
            </div>
            {history === r.id && <HistoryPanel table="rules" rowId={r.id} onClose={() => setHistory(null)} />}
          </li>
        ))}
      </ul>
    </div>
  )
}
