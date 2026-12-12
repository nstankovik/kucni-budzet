import { supabase } from '../lib/supabase'
import { must, useAsync } from '../lib/useAsync'
import { formatRSD, toPara } from '../lib/money'
import { formatDate, formatMonth } from '../lib/dates'
import { PageHeader } from '../layout/PageHeader'
import { BILL_COLUMNS, type Bill } from './api'

/** Plaćeni računi u mesecima pokrivenim izvodom za koje na izvodu nema uplate (odluka 6). */
async function load() {
  const months = (must(await supabase.from('coverage_months').select('month')) as { month: string }[]).map((m) => m.month)
  if (!months.length) return { months, bills: [] as Bill[] }
  const bills = must(await supabase.from('bills').select(BILL_COLUMNS).is('deleted_at', null).in('status', ['placen', 'delimicno']).in('period', months)) as unknown as Bill[]
  const linked = bills.length ? new Set((must(await supabase.from('transactions').select('bill_id').in('bill_id', bills.map((b) => b.id)).is('deleted_at', null)) as { bill_id: number }[]).map((r) => r.bill_id)) : new Set<number>()
  return { months, bills: bills.filter((b) => !linked.has(b.id)) }
}

export function ReconcileList() {
  const { data } = useAsync(load, [])
  return (
    <>
      <PageHeader title="Usklađivanje računa" subtitle="Plaćeni računi u mesecima sa uvezenim izvodom, za koje na izvodu nije pronađena uplata. Ne broje se kao rashod dok se ne povežu." />
      {data?.bills.length === 0 && <p className="card p-6 text-sm text-slate-500">Svi plaćeni računi su povezani sa uplatama.</p>}
      <ul className="space-y-2" aria-label="Za usklađivanje">
        {data?.bills.map((b) => (
          <li key={b.id} className="card flex flex-wrap items-center justify-between gap-2 p-3">
            <div>
              <p className="font-medium">{b.payees?.name ?? 'Račun'} · {formatMonth(b.period)}</p>
              <p className="text-xs text-slate-500">{[b.note, b.paid_on && `plaćeno ${formatDate(b.paid_on)}`].filter(Boolean).join(' · ')}</p>
            </div>
            <p className="num font-semibold">{formatRSD(toPara(b.amount_paid ?? b.amount_due))}</p>
          </li>
        ))}
      </ul>
    </>
  )
}
