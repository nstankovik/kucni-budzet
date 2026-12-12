import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { must, useAsync } from '../lib/useAsync'
import { formatRSD, toPara } from '../lib/money'
import { formatDate } from '../lib/dates'
import { restore, type TrashTable } from '../lib/softDelete'
import { PageHeader } from '../layout/PageHeader'
import { ErrorText } from '../layout/Field'
import { useRole } from '../auth/useRole'

type Item = { table: TrashTable; id: number; title: string; detail: string; deleted_at: string }
const DAY = 86_400_000

type Row = Record<string, string | number | null> & { id: number; deleted_at: string; payees?: { name: string } | null }
const str = (v: unknown) => (v == null ? '' : String(v))

async function load(isAdmin: boolean): Promise<Item[]> {
  const q = async (table: TrashTable, cols: string, map: (r: Row) => Omit<Item, 'table' | 'id' | 'deleted_at'>): Promise<Item[]> => {
    const rows = must(await supabase.from(table).select(cols).not('deleted_at', 'is', null).order('deleted_at', { ascending: false })) as unknown as Row[]
    return rows.map((r) => ({ table, id: r.id, deleted_at: r.deleted_at, ...map(r) }))
  }
  const money = (v: unknown) => (v == null ? '' : formatRSD(toPara(v as string)))
  const parts: Promise<Item[]>[] = [
    q('bills', 'id, period, amount_due, note, deleted_at, payees(name)', (r) => ({
      title: `Račun · ${r.payees?.name ?? ''}`.trim(), detail: [formatDate(str(r.period)).slice(3), money(r.amount_due), str(r.note)].filter(Boolean).join(' · ') })),
    q('cash_allocations', 'id, day, amount_rsd, note, deleted_at', (r) => ({
      title: 'Raspodela gotovine', detail: [formatDate(str(r.day)), money(r.amount_rsd), str(r.note)].filter(Boolean).join(' · ') })),
  ]
  if (isAdmin) {
    parts.push(
      q('transactions', 'id, booked_on, amount_rsd, counterparty, merchant, description, deleted_at', (r) => ({
        title: str(r.merchant ?? r.counterparty ?? r.description) || 'Transakcija',
        detail: [formatDate(str(r.booked_on)), money(r.amount_rsd), r.merchant ? str(r.counterparty) : ''].filter(Boolean).join(' · ') })),
      q('cheques', 'id, number, recipient, amount, deleted_at', (r) => ({ title: `Ček ${str(r.number)} · ${str(r.recipient)}`, detail: money(r.amount) })),
      q('payees', 'id, name, deleted_at', (r) => ({ title: `Primalac · ${str(r.name)}`, detail: '' })),
      q('rules', 'id, pattern, deleted_at', (r) => ({ title: `Pravilo · ${str(r.pattern)}`, detail: '' })),
    )
  }
  return (await Promise.all(parts)).flat().sort((a, b) => b.deleted_at.localeCompare(a.deleted_at))
}

export function TrashPage() {
  const { isAdmin } = useRole()
  const list = useAsync(() => load(isAdmin), [isAdmin])
  const [error, setError] = useState<string | null>(null)
  async function back(i: Item) {
    setError(null)
    try { await restore(i.table, i.id); await list.reload() } catch (e) { setError((e as Error).message) }
  }
  return (
    <>
      <PageHeader title="Obrisano" subtitle="Obrisane stavke se mogu vratiti u roku od 30 dana. Ne broje se u izveštajima." />
      <ErrorText error={error ?? list.error} />
      {list.data?.length === 0 && <p className="card p-6 text-sm text-slate-500">Nema obrisanih stavki.</p>}
      <ul className="space-y-2" aria-label="Obrisane stavke">
        {list.data?.map((i) => {
          const until = new Date(new Date(i.deleted_at).getTime() + 30 * DAY)
          const expired = until.getTime() < Date.now()
          return (
            <li key={`${i.table}-${i.id}`} className="card flex flex-wrap items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{i.title}</p>
                <p className="text-xs text-slate-500">{i.detail}{i.detail && ' · '}
                  {expired ? <span className="text-red-700">ne može se vratiti (rok od 30 dana je istekao)</span> : <>može se vratiti do {formatDate(until.toLocaleDateString('sv-SE'))}</>}
                </p>
              </div>
              <button type="button" className="btn-ghost px-3 py-1.5" disabled={expired} onClick={() => back(i)}>Vrati</button>
            </li>
          )
        })}
      </ul>
    </>
  )
}
