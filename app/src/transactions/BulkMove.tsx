import { useState } from 'react'
import type { Location } from '../lib/refData'

export function BulkMove({ count, locations, onApply, onClear }: { count: number; locations: Location[]; onApply: (loc: number) => void; onClear: () => void }) {
  const [loc, setLoc] = useState('')
  return (
    <div className="sticky top-2 z-10 mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-brand-100 bg-brand-50 p-3 shadow-sm">
      <p className="mr-auto self-center text-sm font-medium text-brand-800">Izabrano: {count}</p>
      <div>
        <label htmlFor="bulk-loc" className="label">Prebaci u</label>
        <select id="bulk-loc" className="field" value={loc} onChange={(e) => setLoc(e.target.value)}>
          <option value="">—</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </div>
      <button type="button" className="btn-primary" disabled={!loc} onClick={() => onApply(Number(loc))}>Primeni</button>
      <button type="button" className="btn-ghost" onClick={onClear}>Poništi izbor</button>
    </div>
  )
}
