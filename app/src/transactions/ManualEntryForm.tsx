import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useRefData } from '../lib/refData'
import { fromPara, parseAmount } from '../lib/money'
import { isoDate } from '../lib/dates'
import { cardLabel } from '../lib/labels'
import { PageHeader } from '../layout/PageHeader'
import { ErrorText, SelectField, TextField } from '../layout/Field'
import { RequireAdmin } from '../auth/RequireAuth'

/** Ručna transakcija: kartični trošak unet unapred (spaja se pri uvozu izvoda) ili prihod bez izvoda. */
export function ManualEntryForm({ mode }: { mode: 'kartica' | 'prihod' }) {
  const ref = useRefData()
  const [f, setF] = useState({ booked_on: isoDate(new Date()), card_id: '', amount: '', category_id: '', location_id: '', description: '' })
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const income = mode === 'prihod'
  const categories = ref.data?.categories.filter((c) => (income ? c.kind === 'prihod' : !['prihod', 'interni'].includes(c.kind))) ?? []

  useEffect(() => {
    if (!ref.data) return
    if (income) setF((x) => ({ ...x, location_id: x.location_id || '3', category_id: x.category_id || String(ref.data!.categories.find((c) => c.name === 'Ostali prihodi')?.id ?? '') }))
  }, [ref.data, income])

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setSaved(false); setF({ ...f, [k]: e.target.value }) }
  function pickCard(value: string) {
    const card = ref.data?.cards.find((c) => c.id === Number(value))
    setSaved(false)
    setF((x) => ({ ...x, card_id: value, location_id: card?.default_location_id ? String(card.default_location_id) : x.location_id }))
  }

  async function save(e: FormEvent) {
    e.preventDefault(); setError(null)
    let para: number
    try { para = Math.abs(parseAmount(f.amount).para) } catch (err) { setError((err as Error).message); return }
    if (!f.category_id || !f.location_id) { setError('Izaberite kategoriju i lokaciju.'); return }
    const amount = fromPara(income ? para : -para)
    const { error: err } = await supabase.from('transactions').insert({
      booked_on: f.booked_on, amount, amount_rsd: amount, kind: income ? 'rucno' : 'kartica', card_id: f.card_id ? Number(f.card_id) : null,
      description: f.description || null, counterparty: f.description || null, category_id: Number(f.category_id), category_source: 'manual',
      location_id: Number(f.location_id), location_source: 'manual', class: income ? 'income' : 'expense', source: 'rucno',
    })
    if (err) { setError(err.message); return }
    setSaved(true); setF((x) => ({ ...x, amount: '', description: '' }))
  }

  return (
    <RequireAdmin>
      <PageHeader title={income ? 'Prihod' : 'Kartični trošak unapred'}
        subtitle={income ? 'Prihod koji nije na izvodu (npr. gotovina).' : 'Kada uvezete izvod, stavka se spaja sa ovom, bez dupliranja.'} />
      <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-2">
        <TextField label="Datum" type="date" required value={f.booked_on} onChange={set('booked_on')} />
        {!income && (
          <SelectField label="Kartica" value={f.card_id} onChange={(e) => pickCard(e.target.value)} required>
            <option value="">—</option>
            {ref.data?.cards.map((c) => <option key={c.id} value={c.id}>{cardLabel(c)}</option>)}
          </SelectField>
        )}
        <TextField label="Iznos" inputMode="decimal" required value={f.amount} onChange={set('amount')} />
        <SelectField label="Kategorija" value={f.category_id} onChange={set('category_id')} required>
          <option value="">—</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
        <SelectField label="Lokacija" value={f.location_id} onChange={set('location_id')} required>
          <option value="">—</option>
          {ref.data?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </SelectField>
        <TextField label="Opis" value={f.description} onChange={set('description')} />
        <div className="flex items-center gap-3 sm:col-span-2">
          <button type="submit" className="btn-primary">Sačuvaj</button>
          {saved && <span role="status" className="text-sm text-emerald-700">Sačuvano</span>}
        </div>
        <ErrorText error={error} />
      </form>
    </RequireAdmin>
  )
}
