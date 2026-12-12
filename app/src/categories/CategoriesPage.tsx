import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { KIND_LABEL, useRefData } from '../lib/refData'
import { ErrorText, SelectField, TextField } from '../layout/Field'

export function CategoriesPage() {
  const ref = useRefData()
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', grp: '', kind: 'opex_varijabilni' })
  const [error, setError] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    const { error: err } = await supabase.from('categories').insert({ name: form.name.trim(), grp: form.grp.trim(), kind: form.kind })
    if (err) { setError(err.message); return }
    setAdding(false); setForm({ name: '', grp: '', kind: 'opex_varijabilni' }); await ref.reload()
  }

  const groups = Object.keys(KIND_LABEL).map((k) => [k, ref.data?.categories.filter((c) => c.kind === k) ?? []] as const)
  return (
    <div className="space-y-4">
      {!adding && <button type="button" className="btn-primary" onClick={() => setAdding(true)}>Dodaj kategoriju</button>}
      {adding && (
        <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-3">
          <TextField label="Naziv" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField label="Grupa" required value={form.grp} onChange={(e) => setForm({ ...form, grp: e.target.value })} />
          <SelectField label="Vrsta" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </SelectField>
          <div className="flex gap-2 sm:col-span-3">
            <button type="submit" className="btn-primary">Sačuvaj</button>
            <button type="button" className="btn-ghost" onClick={() => setAdding(false)}>Otkaži</button>
          </div>
          <ErrorText error={error} />
        </form>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {groups.filter(([, cs]) => cs.length).map(([k, cs]) => (
          <section key={k} className="card p-3">
            <h2 className="mb-2 text-sm font-semibold text-slate-600">{KIND_LABEL[k]}</h2>
            <ul className="space-y-1 text-sm">
              {cs.map((c) => <li key={c.id} className="flex justify-between"><span>{c.name}</span><span className="text-slate-400">{c.grp}</span></li>)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
