import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { supabase } from '../lib/supabase'
import { useRefData } from '../lib/refData'
import { fromPara, parseAmount } from '../lib/money'
import { isoDate } from '../lib/dates'
import { EXPENSE_EXCLUDED } from '../lib/labels'
import { PageHeader } from '../layout/PageHeader'
import { ErrorText, SelectField, TextField } from '../layout/Field'
import { RequireAdmin } from '../auth/RequireAuth'

export function ChequeForm() {
  const ref = useRefData()
  const navigate = useNavigate()
  const [f, setF] = useState({ number: '', issued_on: isoDate(new Date()), recipient: '', purpose: '', amount: '', category_id: '', location_id: '' })
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  async function save(e: FormEvent) {
    e.preventDefault(); setError(null)
    let amount: string | null = null
    try { amount = f.amount ? fromPara(parseAmount(f.amount).para) : null } catch (err) { setError((err as Error).message); return }
    const { error: err } = await supabase.from('cheques').insert({
      number: f.number.trim(), issued_on: f.issued_on, recipient: f.recipient.trim(), purpose: f.purpose || null, amount,
      category_id: f.category_id ? Number(f.category_id) : null, location_id: f.location_id ? Number(f.location_id) : null,
    })
    if (err) { setError(err.code === '23505' ? 'Ček sa ovim brojem već postoji.' : err.message); return }
    navigate('/cekovi')
  }

  return (
    <RequireAdmin>
      <PageHeader title="Nov ček" subtitle="Pri uvozu izvoda ček se spaja po broju, pa umesto „nepoznato“ vidite stvarnu namenu." />
      <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-2">
        <TextField label="Broj čeka" required inputMode="numeric" value={f.number} onChange={set('number')} />
        <TextField label="Datum" type="date" required value={f.issued_on} onChange={set('issued_on')} />
        <TextField label="Primalac" required value={f.recipient} onChange={set('recipient')} />
        <TextField label="Svrha" value={f.purpose} onChange={set('purpose')} />
        <TextField label="Iznos" inputMode="decimal" value={f.amount} onChange={set('amount')} />
        <SelectField label="Kategorija" value={f.category_id} onChange={set('category_id')}>
          <option value="">—</option>
          {ref.data?.categories.filter((c) => !EXPENSE_EXCLUDED.includes(c.kind)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
        <SelectField label="Lokacija" value={f.location_id} onChange={set('location_id')}>
          <option value="">—</option>
          {ref.data?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </SelectField>
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className="btn-primary">Sačuvaj</button>
          <button type="button" className="btn-ghost" onClick={() => navigate(-1)}>Otkaži</button>
        </div>
        <ErrorText error={error} />
      </form>
    </RequireAdmin>
  )
}
