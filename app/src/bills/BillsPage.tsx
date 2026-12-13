import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useParamSetter } from '../lib/useParamSetter'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/useAsync'
import { useRefData } from '../lib/refData'
import { formatRSD, toPara } from '../lib/money'
import { formatDate, isoDate } from '../lib/dates'
import { PageHeader } from '../layout/PageHeader'
import { ErrorText, SelectField, TextField } from '../layout/Field'
import { HistoryPanel } from '../history/HistoryPanel'
import { STATUS_LABEL } from './status'
import { listBills, type Bill } from './api'
import { softDelete } from '../lib/softDelete'
import { useAuth } from '../auth/AuthProvider'
import { ChecklistPanel } from './ChecklistPanel'

const BADGE: Record<Bill['status'], string> = {
  neplacen: 'bg-amber-50 text-amber-800', delimicno: 'bg-orange-50 text-orange-800', placen: 'bg-emerald-50 text-emerald-800', preplata: 'bg-sky-50 text-sky-800',
}

export function BillsPage() {
  const [params, setParam] = useParamSetter()
  const month = params.get('mesec') ?? isoDate(new Date()).slice(0, 7)
  const status = params.get('status') ?? ''
  const ref = useRefData()
  const list = useAsync(() => listBills(month, status), [month, status])
  const [history, setHistory] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const { isAdmin, session } = useAuth()
  async function remove(b: Bill) { try { await softDelete('bills', b.id); await list.reload() } catch (e) { setError((e as Error).message) } }


  async function markPaid(b: Bill) {
    const { error: err } = await supabase.from('bills').update({ amount_paid: b.amount_due, paid_on: isoDate(new Date()), status: 'placen' }).eq('id', b.id)
    if (err) setError(err.message); else await list.reload()
  }

  const total = (list.data ?? []).reduce((s, b) => s + toPara(b.amount_due), 0)
  const view = params.get('prikaz') === 'cek' ? 'cek' : 'lista'
  const tabs = (
    <div role="tablist" aria-label="Prikaz" className="mb-4 inline-flex rounded-lg border border-slate-200 p-0.5">
      {([['lista', 'Lista računa'], ['cek', 'Ček lista']] as const).map(([k, label]) => (
        <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setParam('prikaz', k === 'lista' ? '' : k)}
          className={`rounded-md px-4 py-1.5 text-sm ${view === k ? 'bg-brand-600 text-white' : 'text-slate-600'}`}>{label}</button>
      ))}
    </div>
  )
  if (view === 'cek') return (
    <>
      <PageHeader title="Računi" subtitle="Ček lista: šta je plaćeno po lokaciji i mesecu" actions={<Link to="/racuni/novi" className="btn-primary">Nov račun</Link>} />
      {tabs}
      <ChecklistPanel month={month} onMonth={(m) => setParam('mesec', m)} />
    </>
  )
  return (
    <>
      <PageHeader title="Računi" actions={<><Link to="/racuni/uskladjivanje" className="btn-ghost">Usklađivanje</Link><Link to="/racuni/novi" className="btn-primary">Nov račun</Link></>}
        subtitle={list.data ? `${list.data.length} računa · zaduženje ${formatRSD(total)} RSD` : undefined} />
      {tabs}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-md">
        <TextField label="Mesec" type="month" value={month} onChange={(e) => setParam('mesec', e.target.value)} />
        <SelectField label="Status" value={status} onChange={(e) => setParam('status', e.target.value)}>
          <option value="">Svi</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </SelectField>
      </div>
      <ErrorText error={error ?? list.error} />
      {list.data?.length === 0 && <p className="card p-6 text-sm text-slate-500">Nema računa za izabrani mesec i status.</p>}
      <ul className="space-y-2" aria-label="Računi">
        {list.data?.map((b) => {
          const cat = ref.data?.categories.find((c) => c.id === b.category_id)?.name
          const loc = ref.data?.locations.find((l) => l.id === b.location_id)?.name
          return (
            <li key={b.id} className="card p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{b.payees?.name ?? cat}</p>
                  <p className="text-xs text-slate-500">{[cat, loc, b.note].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="text-right">
                  <p className="num font-semibold">{formatRSD(toPara(b.amount_due))}</p>
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${BADGE[b.status]}`}>{STATUS_LABEL[b.status]}</span>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-slate-500">
                {b.paid_on && <span className="mr-auto">Plaćeno {formatDate(b.paid_on)} · {formatRSD(toPara(b.amount_paid))}</span>}
                {!b.paid_on && b.due_on && <span className="mr-auto">Rok {formatDate(b.due_on)}</span>}
                {b.status !== 'placen' && b.status !== 'preplata' &&
                  <button type="button" className="btn-primary ml-auto px-3 py-1.5" onClick={() => markPaid(b)}>Označi plaćeno</button>}
                <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => navigate(`/racuni/${b.id}`)}>Izmeni</button>
                <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setHistory(history === b.id ? null : b.id)}>Istorija</button>
                {(isAdmin || b.created_by === session?.user.id) && <button type="button" className="btn-danger px-3 py-1.5" onClick={() => remove(b)}>Obriši</button>}
              </div>
              {history === b.id && <HistoryPanel table="bills" rowId={b.id} onClose={() => setHistory(null)} />}
            </li>
          )
        })}
      </ul>
    </>
  )
}
