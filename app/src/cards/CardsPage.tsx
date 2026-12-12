import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useRefData, type Card } from '../lib/refData'
import { SelectField } from '../layout/Field'

function CardRow({ card, locations }: { card: Card; locations: { id: number; name: string }[] }) {
  const [loc, setLoc] = useState(card.default_location_id?.toString() ?? '')
  const [status, setStatus] = useState<string | null>(null)
  async function save() {
    const { error } = await supabase.from('cards').update({ default_location_id: loc ? Number(loc) : null }).eq('id', card.id)
    setStatus(error ? error.message : 'Sačuvano')
  }
  return (
    <li className="flex flex-wrap items-end justify-between gap-3 p-3">
      <div>
        <p className="font-medium">{card.brand} …{card.last4}</p>
        <p className="text-xs text-slate-500">{card.holder_name}</p>
      </div>
      <div className="flex items-end gap-2">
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
  if (!ref.data) return null
  return (
    <ul className="card divide-y divide-slate-100" aria-label="Kartice">
      {ref.data.cards.map((c) => <CardRow key={c.id} card={c} locations={ref.data!.locations} />)}
    </ul>
  )
}
