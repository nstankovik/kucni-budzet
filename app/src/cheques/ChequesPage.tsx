import { Link } from 'react-router'
import { useAsync } from '../lib/useAsync'
import { useRefData } from '../lib/refData'
import { formatRSD, toPara } from '../lib/money'
import { formatDate } from '../lib/dates'
import { PageHeader } from '../layout/PageHeader'
import { useRole } from '../auth/useRole'
import { listCheques } from './api'
import { softDelete } from '../lib/softDelete'

export function ChequesPage() {
  const list = useAsync(listCheques, [])
  const ref = useRefData()
  const { isAdmin } = useRole()
  const open = list.data?.filter((c) => !c.realized) ?? []
  return (
    <>
      <PageHeader title="Čekovi" actions={isAdmin && <Link to="/cekovi/novi" className="btn-primary">Nov ček</Link>}
        subtitle={list.data ? `${open.length} nerealizovanih · ${formatRSD(open.reduce((s, c) => s + toPara(c.amount), 0))} RSD` : undefined} />
      {list.data?.length === 0 && <p className="card p-6 text-sm text-slate-500">Knjiga čekova je prazna.</p>}
      <ul className="space-y-2" aria-label="Čekovi">
        {list.data?.map((c) => (
          <li key={c.id} className="card flex flex-wrap items-center justify-between gap-2 p-3">
            <div>
              <p className="font-medium">{c.recipient} <span className="num text-xs text-slate-500">br. {c.number}</span></p>
              <p className="text-xs text-slate-500">
                {[formatDate(c.issued_on), c.purpose, ref.data?.categories.find((x) => x.id === c.category_id)?.name,
                  ref.data?.locations.find((x) => x.id === c.location_id)?.name].filter(Boolean).join(' · ')}
              </p>
            </div>
            <div className="text-right">
              {isAdmin && !c.realized && <button type="button" className="btn-danger mb-1 px-2 py-1 text-xs" onClick={async () => { await softDelete('cheques', c.id); await list.reload() }}>Obriši</button>}
              <p className="num font-semibold">{c.amount ? formatRSD(toPara(c.amount)) : '—'}</p>
              <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${c.realized ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                {c.realized ? 'Realizovan' : 'Nerealizovan'}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
