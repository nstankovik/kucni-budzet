import { supabase } from '../lib/supabase'
import { must, useAsync } from '../lib/useAsync'
import { useRefData } from '../lib/refData'
import { formatRSD } from '../lib/money'
import { STATUS_LABEL, type BillStatus } from '../bills/status'

const FIELD_LABEL: Record<string, string> = {
  name: 'Naziv', account_number: 'Broj računa', model: 'Model', reference: 'Poziv na broj', purpose: 'Svrha',
  default_category_id: 'Kategorija', category_id: 'Kategorija', default_location_id: 'Lokacija', location_id: 'Lokacija',
  role: 'Uloga', full_name: 'Ime', amount_due: 'Zaduženje', amount_paid: 'Plaćeno', paid_on: 'Datum plaćanja', due_on: 'Rok',
  period: 'Mesec', status: 'Status', note: 'Napomena', pattern: 'Obrazac', merchant: 'Naziv prodavca', priority: 'Prioritet',
  deleted_at: 'Obrisano', amount_rsd: 'Iznos', class: 'Klasa', recipient: 'Primalac', number: 'Broj', day: 'Dan',
  source_location_id: 'Lokacija podizanja', holder_name: 'Vlasnik', counterparty: 'Primalac', payee_id: 'Primalac',
}
const IGNORED = new Set(['updated_at', 'updated_by', 'created_at', 'created_by', 'location_source', 'category_source'])
const ACTION: Record<string, string> = { INSERT: 'Napravljeno', UPDATE: 'Izmenjeno', DELETE: 'Obrisano' }

type Row = { id: number; action: string; old_row: Record<string, unknown> | null; new_row: Record<string, unknown> | null; changed_by: string | null; changed_at: string }

export function HistoryPanel({ table, rowId, onClose }: { table: string; rowId: string | number; onClose?: () => void }) {
  const ref = useRefData()
  const { data } = useAsync(async () => {
    const rows = must(await supabase.from('audit_log').select('id, action, old_row, new_row, changed_by, changed_at')
      .eq('table_name', table).eq('row_id', String(rowId)).order('changed_at', { ascending: false })) as Row[]
    const ids = [...new Set(rows.map((r) => r.changed_by).filter(Boolean))] as string[]
    const people = ids.length ? must(await supabase.from('profiles').select('id, full_name').in('id', ids)) as { id: string; full_name: string }[] : []
    return { rows, people: Object.fromEntries(people.map((p) => [p.id, p.full_name])) }
  }, [table, rowId])

  const show = (key: string, v: unknown): string => {
    if (v === null || v === undefined || v === '') return '—'
    if (key.endsWith('location_id')) return ref.data?.locations.find((l) => l.id === Number(v))?.name ?? String(v)
    if (key.endsWith('category_id')) return ref.data?.categories.find((c) => c.id === Number(v))?.name ?? String(v)
    if (key.startsWith('amount')) return formatRSD(Math.round(Number(v) * 100))
    if (key === 'status') return STATUS_LABEL[v as BillStatus] ?? String(v)
    if (key === 'deleted_at' || key.endsWith('_on')) return new Date(String(v)).toLocaleDateString('sr-Latn-RS')
    return String(v)
  }

  return (
    <section aria-label="Istorija izmena" className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold">Istorija izmena</h3>
        {onClose && <button type="button" className="text-xs text-slate-500 hover:underline" onClick={onClose}>Zatvori</button>}
      </div>
      {!data && <p className="text-slate-500">Učitavanje…</p>}
      {data?.rows.length === 0 && <p className="text-slate-500">Nema zabeleženih izmena.</p>}
      <ol className="space-y-2">
        {data?.rows.map((r) => {
          const changes = r.action === 'UPDATE' && r.old_row && r.new_row
            ? Object.keys(r.new_row).filter((k) => !IGNORED.has(k) && JSON.stringify(r.old_row![k]) !== JSON.stringify(r.new_row![k]))
            : []
          return (
            <li key={r.id} className="rounded-md bg-white p-2">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                <span>{ACTION[r.action]} · {(r.changed_by && data.people[r.changed_by]) || (r.changed_by ? 'korisnik' : 'sistem')}</span>
                <time dateTime={r.changed_at}>{new Date(r.changed_at).toLocaleString('sr-Latn-RS')}</time>
              </div>
              {changes.map((k) => (
                <div key={k}><span className="text-slate-600">{FIELD_LABEL[k] ?? k}:</span> {show(k, r.old_row![k])} → {show(k, r.new_row![k])}</div>
              ))}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
