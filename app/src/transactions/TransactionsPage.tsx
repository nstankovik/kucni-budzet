import { useState } from 'react'
import { useParamSetter } from '../lib/useParamSetter'
import { useAsync } from '../lib/useAsync'
import { KIND_LABEL, useRefData } from '../lib/refData'
import { formatRSD, toPara } from '../lib/money'
import { formatDate, isoDate } from '../lib/dates'
import { cardLabel } from '../lib/labels'
import { PageHeader } from '../layout/PageHeader'
import { ErrorText, SelectField, TextField } from '../layout/Field'
import { useRole } from '../auth/useRole'
import { listTransactions, makeRule, setLocation, type Tx } from './api'
import { TransactionDetail } from './TransactionDetail'
import { BulkMove } from './BulkMove'
import { exportTxXlsx } from './exportRows'

const KINDS: Record<string, string> = { kartica: 'Kartica', nalog: 'Nalog', cek: 'Ček', naknada: 'Naknada', konverzija: 'Konverzija', rucno: 'Ručno' }
type Offer = { name: string; location_id?: number; category_id?: number }

export function TransactionsPage() {
  const [params, setParam] = useParamSetter()
  const { isAdmin } = useRole()
  const ref = useRefData()
  const f = {
    month: params.get('mesec') ?? isoDate(new Date()).slice(0, 7), location: params.get('lokacija') ?? '',
    card: params.get('kartica') ?? '', kind: params.get('nacin') ?? '', category: params.get('kategorija') ?? '',
    from: params.get('od') ?? '', to: params.get('do') ?? '', group: params.get('grupa') ?? '',
  }
  // Iz izveštaja: period (od–do) i grupa troškova (sve kategorije te vrste).
  const groupIds = f.group && ref.data ? ref.data.categories.filter((c) => c.kind === f.group).map((c) => c.id) : undefined
  const waitGroup = !!f.group && !ref.data
  const list = useAsync(async () => (waitGroup ? [] : listTransactions({ ...f, categoryIds: groupIds })), [f.month, f.location, f.card, f.kind, f.category, f.from, f.to, f.group, waitGroup])
  const fromReport = !!(f.from && f.to)
  function clearReport() { for (const k of ['od', 'do', 'grupa']) setParam(k, '') }
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [open, setOpen] = useState<number | null>(null)
  const [offer, setOffer] = useState<Offer | null>(null)
  const [applyExisting, setApplyExisting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const nameOf = (t: Tx) => t.merchant ?? t.counterparty ?? t.description ?? ''

  async function moveOne(t: Tx, loc: number) {
    try {
      await setLocation([t.id], loc); await list.reload()
      if (nameOf(t)) { setOffer({ name: nameOf(t), location_id: loc }); setApplyExisting(false) }
    } catch (e) { setError((e as Error).message) }
  }
  async function moveMany(loc: number) {
    try { await setLocation([...selected], loc); setSelected(new Set()); await list.reload() } catch (e) { setError((e as Error).message) }
  }
  async function confirmRule() {
    if (!offer) return
    try { await makeRule({ ...offer, applyExisting }); setOffer(null); await list.reload() } catch (e) { setError((e as Error).message) }
  }

  const expenses = (list.data ?? []).filter((t) => t.class === 'expense').reduce((s, t) => s + toPara(t.amount_rsd), 0)
  const income = (list.data ?? []).filter((t) => t.class === 'income').reduce((s, t) => s + toPara(t.amount_rsd), 0)
  return (
    <>
      <PageHeader title="Transakcije"
        subtitle={list.data ? `${list.data.length} stavki · rashodi ${formatRSD(-expenses)} RSD${income ? ` · prihodi ${formatRSD(income)} RSD` : ''}` : undefined}
        actions={<button type="button" className="btn-ghost" disabled={!list.data?.length || !ref.data}
          onClick={() => ref.data && list.data && exportTxXlsx(list.data, ref.data, `transakcije-${fromReport ? `${f.from}_${f.to}` : f.month}.xlsx`)}>Izvoz u Excel</button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <TextField label="Mesec" type="month" value={f.month} onChange={(e) => { clearReport(); setParam('mesec', e.target.value) }} />
        <SelectField label="Lokacija" value={f.location} onChange={(e) => setParam('lokacija', e.target.value)}>
          <option value="">Sve</option>{ref.data?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </SelectField>
        <SelectField label="Kartica" value={f.card} onChange={(e) => setParam('kartica', e.target.value)}>
          <option value="">Sve</option>{ref.data?.cards.map((c) => <option key={c.id} value={c.id}>{cardLabel(c)}</option>)}
        </SelectField>
        <SelectField label="Način" value={f.kind} onChange={(e) => setParam('nacin', e.target.value)}>
          <option value="">Svi</option>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </SelectField>
        <SelectField label="Kategorija" value={f.category} onChange={(e) => setParam('kategorija', e.target.value)}>
          <option value="">Sve</option>{ref.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
      </div>
      {fromReport && (
        <section aria-label="Iz izveštaja" className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm">
          <p className="mr-auto">Iz izveštaja: <strong>{f.category ? ref.data?.categories.find((c) => String(c.id) === f.category)?.name : f.group ? KIND_LABEL[f.group] ?? f.group : 'sve kategorije'}</strong>, {formatDate(f.from)} – {formatDate(f.to)}
            <span className="block text-xs text-slate-600">Računi bez uplate na izvodu i raspodela gotovine nisu transakcije, pa se ne vide u ovoj listi.</span></p>
          <button type="button" className="btn-ghost px-3 py-1.5" onClick={clearReport}>Prikaži ceo mesec</button>
        </section>
      )}
      <ErrorText error={error ?? list.error} />
      {offer && (
        <section aria-label="Uvek ovako" className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm">
          <p className="mr-auto">Uvek ovako za „<strong>{offer.name}</strong>“?</p>
          <label className="flex items-center gap-2"><input type="checkbox" checked={applyExisting} onChange={(e) => setApplyExisting(e.target.checked)} />Primeni i na postojeće stavke</label>
          <button type="button" className="btn-primary px-3 py-1.5" onClick={confirmRule}>Napravi pravilo</button>
          <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setOffer(null)}>Ne</button>
        </section>
      )}
      {isAdmin && selected.size > 0 && ref.data && (
        <BulkMove count={selected.size} locations={ref.data.locations} onApply={moveMany} onClear={() => setSelected(new Set())} />
      )}
      {list.data?.length === 0 && <p className="card p-6 text-sm text-slate-500">Nema transakcija za izabrane filtere.</p>}
      <ul className="space-y-2" aria-label="Transakcije">
        {list.data?.map((t) => {
          const cat = ref.data?.categories.find((c) => c.id === t.category_id)
          const card = ref.data?.cards.find((c) => c.id === t.card_id)
          const para = toPara(t.amount_rsd)
          return (
            <li key={t.id} className="card p-3">
              <div className="flex items-start gap-3">
                {isAdmin && (
                  <input type="checkbox" aria-label={`Izaberi ${nameOf(t)}`} className="mt-1.5 h-4 w-4 accent-brand-700" checked={selected.has(t.id)}
                    onChange={(e) => { const s = new Set(selected); if (e.target.checked) s.add(t.id); else s.delete(t.id); setSelected(s) }} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{nameOf(t) || KINDS[t.kind]}</p>
                      {t.merchant && t.counterparty && t.counterparty !== t.merchant && <p className="truncate text-xs text-slate-400">{t.counterparty}</p>}
                      <p className="text-xs text-slate-500">
                        {[formatDate(t.booked_on), cat?.name ?? 'Za razvrstavanje', card ? cardLabel(card) : KINDS[t.kind]].join(' · ')}
                        {t.class !== 'expense' && <span className="ml-1 rounded bg-slate-100 px-1">{t.class === 'income' ? 'prihod' : 'interno'}</span>}
                      </p>
                    </div>
                    <p className={`num font-semibold ${para < 0 ? 'text-slate-900' : 'text-emerald-700'}`}>{formatRSD(para)}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {isAdmin && t.transaction_splits.length === 0 ? (
                      <select aria-label="Lokacija" className="field w-auto py-1.5 text-sm" value={t.location_id} onChange={(e) => moveOne(t, Number(e.target.value))}>
                        {ref.data?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                      </select>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                        {t.transaction_splits.length ? 'Podeljeno' : ref.data?.locations.find((l) => l.id === t.location_id)?.name}
                      </span>
                    )}
                    <button type="button" className="btn-ghost ml-auto px-3 py-1.5" onClick={() => setOpen(open === t.id ? null : t.id)}>Detalji</button>
                  </div>
                  {open === t.id && ref.data && (
                    <TransactionDetail tx={t} isAdmin={isAdmin} ref={ref.data} onChanged={() => list.reload()}
                      onCategoryChanged={(category_id) => nameOf(t) && setOffer({ name: nameOf(t), category_id })} />
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
