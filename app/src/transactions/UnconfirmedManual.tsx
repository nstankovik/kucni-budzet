import { useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { must, useAsync } from '../lib/useAsync'
import { formatRSD, toPara } from '../lib/money'
import { formatDate } from '../lib/dates'
import { softDelete } from '../lib/softDelete'
import { possibleDuplicates } from './duplicates'

type Row = { id: number; booked_on: string; amount_rsd: string; card_id: number | null; counterparty: string | null; merchant: string | null; description: string | null }
const shift = (iso: string, d: number) => { const x = new Date(`${iso}T12:00:00`); x.setDate(x.getDate() + d); return x.toLocaleDateString('sv-SE') }

async function load(from: string, to: string) {
  const cols = 'id, booked_on, amount_rsd, card_id, counterparty, merchant, description'
  const [manual, booked] = await Promise.all([
    supabase.from('transactions').select(cols).eq('source', 'rucno').eq('class', 'expense').is('deleted_at', null).not('card_id', 'is', null)
      .gte('booked_on', from).lte('booked_on', to).then(must),
    supabase.from('transactions').select(cols).eq('source', 'izvod').eq('class', 'expense').is('deleted_at', null).not('card_id', 'is', null)
      .gte('booked_on', shift(from, -7)).lte('booked_on', shift(to, 7)).then(must),
  ])
  return { manual: manual as Row[], booked: booked as Row[] }
}

/** Posle uvoza: ručno uneti troškovi karticom iz perioda izvoda koje izvod nije potvrdio (mogući duplikati). */
export function UnconfirmedManual({ from, to }: { from: string; to: string }) {
  const data = useAsync(() => load(from, to), [from, to])
  const [error, setError] = useState<string | null>(null)
  const items = useMemo(() => {
    if (!data.data) return []
    const booked = data.data.booked.map((b) => ({ ...b, para: toPara(b.amount_rsd), date: b.booked_on }))
    return data.data.manual.map((m) => {
      const d = possibleDuplicates({ para: toPara(m.amount_rsd), date: m.booked_on, card_id: m.card_id }, booked)
      return { m, match: d.exact[0] ?? d.near[0] ?? null }
    })
  }, [data.data])
  if (!items.length) return null
  async function remove(id: number) { try { await softDelete('transactions', id); await data.reload() } catch (e) { setError((e as Error).message) } }
  return (
    <section aria-label="Nepotvrđeni ručni troškovi" className="card mb-4 border-amber-200 bg-amber-50 p-4 text-sm">
      <h2 className="mb-1 font-medium text-amber-900">Ručno uneti troškovi koje izvod nije potvrdio ({items.length})</h2>
      <p className="mb-3 text-amber-900/80">Ako je trošak na izvodu pod malo drugačijim iznosom ili datumom, uklonite ručni unos da se ne broji dvaput. Uklonjeno ide u Obrisano (30 dana).</p>
      <ul className="space-y-2">
        {items.map(({ m, match }) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2" aria-label={`Ručni unos ${m.description ?? ''}`}>
            <span>{formatDate(m.booked_on)} · {m.description ?? m.counterparty ?? 'bez opisa'} · <span className="num font-medium">{formatRSD(-toPara(m.amount_rsd))}</span> RSD
              {match && <span className="block text-xs text-slate-600">Možda je ovo na izvodu: {formatDate(match.booked_on)} · {match.merchant ?? match.counterparty} · {formatRSD(-toPara(match.amount_rsd))} RSD</span>}
            </span>
            <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => void remove(m.id)}>Ukloni ručni unos</button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </section>
  )
}
