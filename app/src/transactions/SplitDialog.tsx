import { useState } from 'react'
import type { Location } from '../lib/refData'
import { splitByPercent, splitError } from './splits'
import { saveSplits } from './api'
import { toPara } from '../lib/money'

export function SplitDialog({ txId, amountRsd, locations, onDone, onCancel }: {
  txId: number; amountRsd: string; locations: Location[]; onDone: () => void; onCancel: () => void
}) {
  const [pct, setPct] = useState<Record<number, string>>({})
  const [error, setError] = useState<string | null>(null)
  const total = toPara(amountRsd)

  async function save() {
    const parts = locations.map((l) => ({ location_id: l.id, pct: Number((pct[l.id] ?? '').replace(',', '.')) || 0 })).filter((p) => p.pct > 0)
    const paras = splitByPercent(total, parts)
    const err = splitError(total, paras.map((p) => p.para), parts.map((p) => p.pct))
    if (err) { setError(err); return }
    try { await saveSplits(txId, paras); onDone() } catch (e) { setError((e as Error).message) }
  }

  return (
    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
      <p className="mb-2 text-sm font-medium">Podela po lokacijama (u %)</p>
      <div className="grid grid-cols-3 gap-2">
        {locations.map((l) => (
          <div key={l.id}>
            <label htmlFor={`pct-${txId}-${l.id}`} className="label">{l.name} %</label>
            <input id={`pct-${txId}-${l.id}`} inputMode="decimal" className="field num" value={pct[l.id] ?? ''}
              onChange={(e) => setPct({ ...pct, [l.id]: e.target.value })} />
          </div>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn-primary" onClick={save}>Sačuvaj podelu</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>Otkaži</button>
      </div>
    </div>
  )
}
