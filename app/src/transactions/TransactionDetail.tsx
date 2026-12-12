import { useState } from 'react'
import type { Card, Category, Location } from '../lib/refData'
import { formatRSD, toPara } from '../lib/money'
import { formatDate } from '../lib/dates'
import { cardLabel } from '../lib/labels'
import { HistoryPanel } from '../history/HistoryPanel'
import { SplitDialog } from './SplitDialog'
import { saveSplits, setCategory, type Tx } from './api'
import { softDelete } from '../lib/softDelete'

const SOURCE: Record<string, string> = { manual: 'ručno', rule: 'pravilo', bill: 'račun', payee: 'primalac', seed: 'početno pravilo', address: 'adresa', card: 'kartica', default: 'podrazumevano' }

export function TransactionDetail({ tx, isAdmin, ref, onChanged, onCategoryChanged }: {
  tx: Tx; isAdmin: boolean; ref: { locations: Location[]; categories: Category[]; cards: Card[] }
  onChanged: () => void; onCategoryChanged: (categoryId: number) => void
}) {
  const [splitting, setSplitting] = useState(false)
  const [history, setHistory] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const loc = (id: number) => ref.locations.find((l) => l.id === id)?.name
  const card = ref.cards.find((c) => c.id === tx.card_id)

  async function changeCategory(value: string) {
    try { await setCategory(tx.id, Number(value)); onCategoryChanged(Number(value)); onChanged() } catch (e) { setError((e as Error).message) }
  }
  async function removeSplit() {
    try { await saveSplits(tx.id, []); onChanged() } catch (e) { setError((e as Error).message) }
  }

  return (
    <section aria-label="Detalji transakcije" className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-slate-500">Datum</dt><dd>{formatDate(tx.booked_on)}</dd>
        <dt className="text-slate-500">Opis</dt><dd className="break-words">{[tx.counterparty, tx.description].filter(Boolean).join(' · ') || '—'}</dd>
        {card && <><dt className="text-slate-500">Kartica</dt><dd>{cardLabel(card)} · {card.holder_name}</dd></>}
        {tx.currency !== 'RSD' && <><dt className="text-slate-500">Iznos u valuti</dt><dd className="num">{tx.amount} {tx.currency}</dd></>}
        <dt className="text-slate-500">Lokacija</dt><dd>{loc(tx.location_id)} <span className="text-xs text-slate-400">({SOURCE[tx.location_source]})</span></dd>
      </dl>
      <div className="mt-3 max-w-sm">
        {isAdmin ? (
          <>
            <label htmlFor={`cat-${tx.id}`} className="label">Kategorija</label>
            <select id={`cat-${tx.id}`} className="field" value={tx.category_id ?? ''} onChange={(e) => changeCategory(e.target.value)}>
              <option value="">—</option>
              {ref.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </>
        ) : <p><span className="text-slate-500">Kategorija:</span> {ref.categories.find((c) => c.id === tx.category_id)?.name ?? '—'}</p>}
      </div>
      {tx.transaction_splits.length > 0 && (
        <ul aria-label="Podela" className="mt-3 space-y-1">
          {tx.transaction_splits.map((s) => (
            <li key={s.id} className="flex justify-between rounded bg-white px-2 py-1"><span>{loc(s.location_id)}</span><span className="num">{formatRSD(toPara(s.amount_rsd))}</span></li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {isAdmin && tx.class === 'expense' && !splitting && <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setSplitting(true)}>Podeli</button>}
        {isAdmin && tx.transaction_splits.length > 0 && <button type="button" className="btn-ghost px-3 py-1.5" onClick={removeSplit}>Ukloni podelu</button>}
        <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setHistory((h) => !h)}>Istorija</button>
        {isAdmin && <button type="button" className="btn-danger ml-auto px-3 py-1.5" onClick={async () => { try { await softDelete('transactions', tx.id); onChanged() } catch (e) { setError((e as Error).message) } }}>Obriši</button>}
      </div>
      {splitting && <SplitDialog txId={tx.id} amountRsd={tx.amount_rsd} locations={ref.locations}
        onDone={() => { setSplitting(false); onChanged() }} onCancel={() => setSplitting(false)} />}
      {history && <HistoryPanel table="transactions" rowId={tx.id} onClose={() => setHistory(false)} />}
    </section>
  )
}
