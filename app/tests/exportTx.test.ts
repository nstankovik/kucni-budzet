import { describe, expect, it } from 'vitest'
import { txRows } from '../src/transactions/exportRows'
import type { Tx } from '../src/transactions/api'

const tx = (o: Partial<Tx>): Tx => ({ id: 1, booked_on: '2026-11-06', amount: '-1500.50', amount_rsd: '-1500.50', currency: 'RSD', kind: 'kartica', card_id: 7,
  counterparty: 'LIDL 123', merchant: 'Lidl', description: null, category_id: 3, category_source: 'rule', location_id: 1, location_source: 'card', class: 'expense',
  bill_id: null, cheque_id: null, source: 'izvod', transaction_splits: [], ...o })
const ref = { categories: [{ id: 3, name: 'Hrana i domaćinstvo' }], locations: [{ id: 1, name: 'Valjevo' }, { id: 2, name: 'Vranje' }], cards: [{ id: 7, brand: 'Dina', last4: '1682' }] }

describe('txRows', () => {
  it('pravi zaglavlje i red sa datumom, nazivom, kategorijom, lokacijom, karticom i iznosom', () => {
    const rows = txRows([tx({})], ref)
    expect(rows[0]).toEqual(['Datum', 'Naziv', 'Primalac / prodavac (sa izvoda)', 'Opis', 'Kategorija', 'Lokacija', 'Kartica', 'Način', 'Vrsta', 'Iznos (RSD)', 'Iznos u valuti', 'Valuta'])
    expect(rows[1]).toEqual(['06.11.2026.', 'Lidl', 'LIDL 123', '', 'Hrana i domaćinstvo', 'Valjevo', 'Dina …1682', 'Kartica', 'rashod', -1500.5, -1500.5, 'RSD'])
  })
  it('označava prihod, podelu po lokacijama i stavku bez kategorije', () => {
    const [, r] = txRows([tx({ class: 'income', amount: '318935.86', amount_rsd: '318935.86', category_id: null, card_id: null, kind: 'nalog',
      transaction_splits: [{ id: 1, location_id: 1, amount_rsd: '-1000' }, { id: 2, location_id: 2, amount_rsd: '-500.50' }] })], ref)
    expect(r.slice(4, 10)).toEqual(['Za razvrstavanje', 'Podeljeno: Valjevo 1.000,00 · Vranje 500,50', '', 'Nalog', 'prihod', 318935.86])
  })
})
