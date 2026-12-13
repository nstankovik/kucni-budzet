import { useEffect, useState, type FormEvent } from 'react'
import { possibleDuplicates } from './duplicates'
import { supabase } from '../lib/supabase'
import { useRefData } from '../lib/refData'
import { formatRSD, fromPara, parseAmount, toPara } from '../lib/money'
import { formatDate, isoDate } from '../lib/dates'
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

  const [warn, setWarn] = useState<{ text: string; items: string[] } | null>(null)

  /** Pre čuvanja troška: da li je isti ili sličan trošak već na izvodu, ili je izvod za taj mesec već uvezen. */
  async function duplicateWarning(para: number): Promise<{ text: string; items: string[] } | null> {
    if (income || !f.card_id) return null
    const around = (n: number) => { const x = new Date(`${f.booked_on}T12:00:00`); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv-SE') }
    const [{ data: booked }, { data: cov }] = await Promise.all([
      supabase.from('transactions').select('id, booked_on, amount_rsd, card_id, merchant, counterparty').eq('source', 'izvod').eq('card_id', Number(f.card_id))
        .is('deleted_at', null).gte('booked_on', around(-7)).lte('booked_on', around(7)),
      supabase.from('coverage_months').select('month').eq('month', `${f.booked_on.slice(0, 7)}-01`),
    ])
    const rows = ((booked ?? []) as { id: number; booked_on: string; amount_rsd: string; card_id: number | null; merchant: string | null; counterparty: string | null }[])
      .map((b) => ({ ...b, para: toPara(b.amount_rsd), date: b.booked_on }))
    const dup = possibleDuplicates({ para: -para, date: f.booked_on, card_id: Number(f.card_id) }, rows)
    const list = [...dup.exact, ...dup.near].slice(0, 3).map((b) => `${formatDate(b.booked_on)} · ${b.merchant ?? b.counterparty ?? ''} · ${formatRSD(-b.para)} RSD`)
    if (list.length) return { text: dup.exact.length ? 'Isti trošak već postoji na izvodu:' : 'Na izvodu postoji sličan trošak:', items: list }
    if (cov?.length) return { text: 'Izvod za ovaj mesec je već uvezen. Ako je trošak na izvodu, ne unosite ga ručno, jer bi se brojao dvaput.', items: [] }
    return null
  }

  async function save(e: FormEvent, force = false) {
    e.preventDefault(); setError(null); setSaved(false)
    let para: number
    try { para = Math.abs(parseAmount(f.amount).para) } catch (err) { setError((err as Error).message); return }
    if (!f.category_id || !f.location_id) { setError('Izaberite kategoriju i lokaciju.'); return }
    const amount = fromPara(income ? para : -para)
    if (!force) { const w = await duplicateWarning(para); if (w) { setWarn(w); return } }
    setWarn(null)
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
        {warn && (
          <div role="alert" aria-label="Mogući duplikat" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-2">
            <p className="font-medium">{warn.text}</p>
            {warn.items.length > 0 && <ul className="mt-1 list-disc pl-5">{warn.items.map((t) => <li key={t}>{t}</li>)}</ul>}
            <div className="mt-2 flex gap-2">
              <button type="button" className="btn-ghost px-3 py-1.5" onClick={(e) => void save(e as unknown as FormEvent, true)}>Ipak sačuvaj</button>
              <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setWarn(null)}>Odustani</button>
            </div>
          </div>
        )}
        <ErrorText error={error} />
      </form>
    </RequireAdmin>
  )
}
