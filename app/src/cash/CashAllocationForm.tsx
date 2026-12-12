import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useRefData } from '../lib/refData'
import { formatRSD, fromPara, parseAmount } from '../lib/money'
import { isoDate } from '../lib/dates'
import { cardLabel, EXPENSE_EXCLUDED } from '../lib/labels'
import { PageHeader } from '../layout/PageHeader'
import { ErrorText, SelectField, TextField } from '../layout/Field'
import { cashMonth } from './api'
import { supabase as sb } from '../lib/supabase'
import { softDelete } from '../lib/softDelete'
import { useAuth } from '../auth/AuthProvider'
import { toPara } from '../lib/money'

type Alloc = { id: number; day: string; amount_rsd: string; category_id: number; location_id: number; note: string | null; created_by: string | null }

type Summary = Awaited<ReturnType<typeof cashMonth>>

export function CashAllocationForm() {
  const ref = useRefData()
  const [f, setF] = useState({ day: isoDate(new Date()), card_id: '', source_location_id: '', location_id: '', category_id: '', amount: '', note: '' })
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const gotovinaId = ref.data?.categories.find((c) => c.name === 'Gotovina (bankomat)')?.id
  const month = f.day.slice(0, 7)
  const { isAdmin, session } = useAuth()
  const [allocs, setAllocs] = useState<Alloc[]>([])
  const loadAllocs = async (m: string) => {
    const [y, mm] = m.split('-').map(Number)
    const { data } = await sb.from('cash_allocations').select('id, day, amount_rsd, category_id, location_id, note, created_by').is('deleted_at', null)
      .gte('day', `${m}-01`).lte('day', new Date(y, mm, 0).toLocaleDateString('sv-SE')).order('day')
    setAllocs((data as Alloc[] | null) ?? [])
  }
  useEffect(() => { void loadAllocs(month) }, [month, saved])

  useEffect(() => {
    if (!gotovinaId || !month) return
    let alive = true
    cashMonth(month, f.card_id ? Number(f.card_id) : null, gotovinaId).then((s) => {
      if (!alive) return
      setSummary(s)
      const card = ref.data?.cards.find((c) => c.id === Number(f.card_id))
      const suggested = s.sourceLocation ?? card?.default_location_id ?? null
      setF((x) => ({ ...x, source_location_id: suggested ? String(suggested) : x.source_location_id,
        location_id: x.location_id || (suggested ? String(suggested) : '') }))
    })
    return () => { alive = false }
  }, [month, f.card_id, gotovinaId, ref.data])

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setSaved(false); setWarning(null); setF({ ...f, [k]: e.target.value }) }

  async function save(e: FormEvent) {
    e.preventDefault(); setError(null)
    let para: number
    try { para = parseAmount(f.amount).para } catch (err) { setError((err as Error).message); return }
    if (para <= 0) { setError('Iznos mora biti veći od nule.'); return }
    if (!f.category_id || !f.source_location_id || !f.location_id) { setError('Izaberite kategoriju i obe lokacije.'); return }
    if (summary && !warning && summary.allocated + para > summary.withdrawn) {
      setWarning(`Raspoređeno više nego što je podignuto (${formatRSD(summary.allocated + para)} od ${formatRSD(summary.withdrawn)}).`)
      return
    }
    const { error: err } = await supabase.from('cash_allocations').insert({
      day: f.day, card_id: f.card_id ? Number(f.card_id) : null, source_location_id: Number(f.source_location_id),
      location_id: Number(f.location_id), category_id: Number(f.category_id), amount_rsd: fromPara(para), note: f.note || null,
    })
    if (err) { setError(err.message); return }
    setSaved(true); setWarning(null)
    setSummary((s) => (s ? { ...s, allocated: s.allocated + para } : s))
    setF((x) => ({ ...x, amount: '', note: '' }))
  }

  return (
    <>
      <PageHeader title="Raspodela gotovine" subtitle="Podignuta gotovina se raspoređuje po kategorijama i lokacijama; ukupan rashod se ne menja." />
      <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-2">
        <TextField label="Dan" type="date" required value={f.day} onChange={set('day')} />
        <SelectField label="Kartica" value={f.card_id} onChange={set('card_id')}>
          <option value="">Bez kartice</option>
          {ref.data?.cards.map((c) => <option key={c.id} value={c.id}>{cardLabel(c)}</option>)}
        </SelectField>
        <p data-testid="cash-summary" className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800 sm:col-span-2">
          {summary ? `U mesecu podignuto ${formatRSD(summary.withdrawn)} · raspoređeno ${formatRSD(summary.allocated)} od ${formatRSD(summary.withdrawn)}` : 'Učitavanje…'}
        </p>
        <SelectField label="Lokacija podizanja" value={f.source_location_id} onChange={set('source_location_id')}>
          <option value="">—</option>
          {ref.data?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </SelectField>
        <SelectField label="Lokacija potrošnje" value={f.location_id} onChange={set('location_id')}>
          <option value="">—</option>
          {ref.data?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </SelectField>
        <SelectField label="Kategorija" value={f.category_id} onChange={set('category_id')} required>
          <option value="">—</option>
          {ref.data?.categories.filter((c) => !EXPENSE_EXCLUDED.includes(c.kind) && c.kind !== 'gotovina').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
        <TextField label="Iznos" inputMode="decimal" required value={f.amount} onChange={set('amount')} />
        <div className="sm:col-span-2"><TextField label="Napomena" value={f.note} onChange={set('note')} /></div>
        {warning && <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:col-span-2">{warning}</p>}
        <div className="flex items-center gap-3 sm:col-span-2">
          <button type="submit" className="btn-primary">{warning ? 'Ipak sačuvaj' : 'Sačuvaj'}</button>
          {saved && <span role="status" className="text-sm text-emerald-700">Sačuvano</span>}
        </div>
        <ErrorText error={error} />
      </form>
      {allocs.length > 0 && (
        <section className="card mt-4 p-3" aria-label="Raspodele u mesecu">
          <h2 className="mb-2 font-semibold">Raspodele u mesecu</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {allocs.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 py-1.5">
                <span>{a.day.slice(8, 10)}.{a.day.slice(5, 7)}. · {ref.data?.categories.find((c) => c.id === a.category_id)?.name} · {ref.data?.locations.find((l) => l.id === a.location_id)?.name}{a.note ? ` · ${a.note}` : ''}</span>
                <span className="flex items-center gap-2"><span className="num">{formatRSD(toPara(a.amount_rsd))}</span>
                  {(isAdmin || a.created_by === session?.user.id) && <button type="button" className="btn-danger px-2 py-1 text-xs"
                    onClick={async () => { await softDelete('cash_allocations', a.id); await loadAllocs(month); setSummary((s) => (s ? { ...s, allocated: s.allocated - toPara(a.amount_rsd) } : s)) }}>Obriši</button>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
