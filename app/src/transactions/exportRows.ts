// Redovi za izvoz liste transakcija u Excel (bez pristupa bazi).
import { formatRSD, toPara } from '../lib/money'
import { formatDate } from '../lib/dates'
import type { Tx } from './api'

export const KIND_NAMES: Record<string, string> = { kartica: 'Kartica', nalog: 'Nalog', cek: 'Ček', naknada: 'Naknada', konverzija: 'Konverzija', rucno: 'Ručno', gotovina: 'Gotovina', ostalo: 'Ostalo' }
const CLASS_NAMES = { expense: 'rashod', income: 'prihod', internal: 'interno' } as const

type Ref = { categories: { id: number; name: string }[]; locations: { id: number; name: string }[]; cards: { id: number; brand: string; last4: string }[] }

export function txRows(list: Tx[], ref: Ref): (string | number)[][] {
  const loc = (id: number) => ref.locations.find((l) => l.id === id)?.name ?? ''
  const head = ['Datum', 'Naziv', 'Primalac / prodavac (sa izvoda)', 'Opis', 'Kategorija', 'Lokacija', 'Kartica', 'Način', 'Vrsta', 'Iznos (RSD)', 'Iznos u valuti', 'Valuta']
  return [head, ...list.map((t) => {
    const card = ref.cards.find((c) => c.id === t.card_id)
    const location = t.transaction_splits.length
      ? `Podeljeno: ${t.transaction_splits.map((s) => `${loc(s.location_id)} ${formatRSD(Math.abs(toPara(s.amount_rsd)))}`).join(' · ')}`
      : loc(t.location_id)
    return [
      formatDate(t.booked_on), t.merchant ?? t.counterparty ?? '', t.counterparty ?? '', t.description ?? '',
      ref.categories.find((c) => c.id === t.category_id)?.name ?? 'Za razvrstavanje', location,
      card ? `${card.brand} …${card.last4}` : '', KIND_NAMES[t.kind] ?? t.kind, CLASS_NAMES[t.class],
      toPara(t.amount_rsd) / 100, toPara(t.amount) / 100, t.currency,
    ]
  })]
}

export async function exportTxXlsx(list: Tx[], ref: Ref, filename: string) {
  const XLSX = await import('xlsx')
  const ws = XLSX.utils.aoa_to_sheet(txRows(list, ref))
  ws['!cols'] = [12, 28, 36, 36, 26, 22, 16, 11, 9, 14, 14, 8].map((wch) => ({ wch }))
  ws['!autofilter'] = { ref: `A1:L${list.length + 1}` }
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Transakcije')
  XLSX.writeFile(wb, filename)
}
