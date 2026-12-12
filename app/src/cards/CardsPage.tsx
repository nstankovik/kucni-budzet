import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useRefData, type Card } from '../lib/refData'
import { SelectField, TextField } from '../layout/Field'
import { BRANDS, NewCardForm } from './newCard'

function CardRow({ card, locations }: { card: Card; locations: { id: number; name: string }[] }) {
  const [loc, setLoc] = useState(card.default_location_id?.toString() ?? '')
  const [holder, setHolder] = useState(card.holder_name)
  const [brand, setBrand] = useState(card.brand)
  const [status, setStatus] = useState<string | null>(null)
  async function save() {
    if (!holder.trim()) { setStatus('Upišite vlasnika.'); return }
    const { error } = await supabase.from('cards').update({ default_location_id: loc ? Number(loc) : null, holder_name: holder.trim(), brand }).eq('id', card.id)
    setStatus(error ? error.message : 'Sačuvano')
  }
  return (
    <li className="flex flex-wrap items-end justify-between gap-3 p-3">
      <div>
        <p className="font-medium">{card.brand} …{card.last4}</p>
        <p className="text-xs text-slate-500">{card.holder_name}</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <TextField label="Vlasnik" value={holder} onChange={(e) => { setHolder(e.target.value); setStatus(null) }} />
        <SelectField label="Vrsta" value={brand} onChange={(e) => { setBrand(e.target.value); setStatus(null) }}>
          {[...new Set([brand, ...BRANDS])].map((b) => <option key={b}>{b}</option>)}
        </SelectField>
        <SelectField label="Podrazumevana lokacija" value={loc} onChange={(e) => { setLoc(e.target.value); setStatus(null) }}>
          <option value="">—</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </SelectField>
        <button type="button" className="btn-primary" onClick={save}>Sačuvaj</button>
        {status && <span className="text-xs text-slate-600">{status}</span>}
      </div>
    </li>
  )
}

export function CardsPage() {
  const ref = useRefData()
  const [added, setAdded] = useState<string | null>(null)
  if (!ref.data) return null
  return (
    <>
      <ul className="card divide-y divide-slate-100" aria-label="Kartice">
        {ref.data.cards.map((c) => <CardRow key={c.id} card={c} locations={ref.data!.locations} />)}
      </ul>
      <section aria-label="Dodaj karticu" className="card mt-4 p-4">
        <h2 className="mb-3 font-medium">Nova kartica</h2>
        <NewCardForm existing={ref.data.cards.map((c) => c.last4)} locations={ref.data.locations}
          onAdded={(c) => { setAdded(`Dodata kartica …${c.last4}.`); void ref.reload() }} />
        {added && <p role="status" className="mt-2 text-sm text-emerald-800">{added}</p>}
      </section>
    </>
  )
}
