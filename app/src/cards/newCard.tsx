import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { SelectField, TextField } from '../layout/Field'
import { cardError } from './cardRules'

export const BRANDS = ['Mastercard', 'Visa', 'Dina', 'Maestro', 'American Express', 'Druga']

type Props = { existing: string[]; locations: { id: number; name: string }[]; last4?: string; onAdded: (card: { id: number; last4: string; default_location_id: number | null }) => void; compact?: boolean }

/** Forma za novu karticu (Podešavanja → Kartice i pregled uvoza izvoda). Kartice dodaje samo administrator. */
export function NewCardForm({ existing, locations, last4 = '', onAdded, compact }: Props) {
  const [f, setF] = useState({ last4, brand: 'Mastercard', holder_name: '', location: '' })
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    const err = cardError(f.last4.trim(), existing) ?? (f.holder_name.trim() ? null : 'Upišite ime vlasnika kartice.')
    if (err) { setError(err); return }
    const { data, error } = await supabase.from('cards').insert({ last4: f.last4.trim(), brand: f.brand, holder_name: f.holder_name.trim(),
      default_location_id: f.location ? Number(f.location) : null }).select('id, last4, default_location_id').single()
    if (error) { setError(error.code === '23505' ? `Kartica …${f.last4} već postoji.` : error.message); return }
    setError(null); setF({ last4: '', brand: 'Mastercard', holder_name: '', location: '' })
    onAdded(data)
  }
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <form onSubmit={submit} aria-label={last4 ? `Nova kartica …${last4}` : 'Nova kartica'} className={`grid gap-3 ${compact ? 'sm:grid-cols-5' : 'sm:grid-cols-2'} items-end`}>
      <TextField label="Poslednje 4 cifre" inputMode="numeric" maxLength={4} value={f.last4} onChange={set('last4')} readOnly={!!last4} />
      <SelectField label="Vrsta" value={f.brand} onChange={set('brand')}>{BRANDS.map((b) => <option key={b}>{b}</option>)}</SelectField>
      <TextField label="Vlasnik" value={f.holder_name} onChange={set('holder_name')} placeholder="npr. Ime Prezime" />
      <SelectField label="Podrazumevana lokacija" value={f.location} onChange={set('location')}>
        <option value="">—</option>
        {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </SelectField>
      <button type="submit" className="btn-primary">Dodaj karticu</button>
      {error && <p role="alert" className="text-sm text-red-700 sm:col-span-full">{error}</p>}
    </form>
  )
}
