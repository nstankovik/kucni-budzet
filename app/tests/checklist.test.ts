import { describe, expect, it } from 'vitest'
import { checklistRows, exportGrid, type ChecklistBill, type ChecklistItem, type ChecklistTx } from '../src/bills/checklist'
import { parseRacuniXlsx } from '../src/import-excel/parseRacuniXlsx'

const item = (o: Partial<ChecklistItem>): ChecklistItem => ({ id: 1, location_id: 1, name: 'Struja', category_id: 8, payee_id: 5, sort: 1, ...o })
const bill = (o: Partial<ChecklistBill>): ChecklistBill => ({ id: 10, checklist_item_id: null, category_id: 8, payee_id: 5, location_id: 1, period: '2026-03-01',
  amount_due: '3538.26', amount_paid: '3538.26', paid_on: '2026-03-16', status: 'placen', ...o })
const tx = (o: Partial<ChecklistTx>): ChecklistTx => ({ id: 100, booked_on: '2026-03-16', amount_rsd: '-3538.26', category_id: 8, location_id: 1, bill_id: null, ...o })

describe('checklistRows', () => {
  it('povezuje stavku sa računom tog meseca i lokacije (i bez oznake stavke na računu)', () => {
    const [r] = checklistRows([item({})], [bill({})], [], 1, '2026-03')
    expect(r).toMatchObject({ bill: { id: 10 }, state: 'placeno', paid: 353826, due: 353826, date: '2026-03-16' })
  })

  it('račun označen stavkom ima prednost; drugi mesec i druga lokacija se ne mešaju', () => {
    const rows = checklistRows([item({ id: 1 }), item({ id: 2, name: 'Struja 2', payee_id: null })],
      [bill({ id: 11, checklist_item_id: 2 }), bill({ id: 12, period: '2026-04-01' }), bill({ id: 13, location_id: 2 })], [], 1, '2026-03')
    expect(rows.map((r) => r.bill?.id ?? null)).toEqual([null, 11])
  })

  it('bez računa, a sa uplatom na izvodu iste kategorije i lokacije: nudi prenos', () => {
    const [r] = checklistRows([item({})], [], [tx({}), tx({ id: 101, location_id: 2 })], 1, '2026-03')
    expect(r).toMatchObject({ state: 'sa_izvoda', statement: { para: 353826, date: '2026-03-16' } })
  })

  it('stanja: duguje, delimično, prazno', () => {
    expect(checklistRows([item({})], [bill({ amount_paid: null, paid_on: null, status: 'neplacen' })], [], 1, '2026-03')[0].state).toBe('duguje')
    expect(checklistRows([item({})], [bill({ amount_paid: '1000', status: 'delimicno' })], [], 1, '2026-03')[0].state).toBe('delimicno')
    expect(checklistRows([item({})], [], [], 1, '2026-03')[0].state).toBe('prazno')
  })

  it('redovi su poređani po redosledu stavki', () => {
    const rows = checklistRows([item({ id: 2, name: 'B', sort: 2 }), item({ id: 1, name: 'A', sort: 1 })], [], [], 1, '2026-03')
    expect(rows.map((r) => r.item.name)).toEqual(['A', 'B'])
  })
})

describe('exportGrid', () => {
  const items = [item({ id: 1, name: 'Struja' }), item({ id: 2, name: 'Voda', category_id: 9, payee_id: null, sort: 2 })]
  const bills = [bill({ checklist_item_id: 1, period: '2031-01-01', amount_paid: '3000', amount_due: null, paid_on: '2031-01-14' }),
    bill({ id: 11, checklist_item_id: 2, category_id: 9, payee_id: null, period: '2031-02-01', amount_paid: '1200.5', amount_due: '1200.5', paid_on: '2031-02-20' })]
  const grid = exportGrid(items, bills, 2031)

  it('ima raspored kao Računi.xlsx: godina, Mesec + stavke, podzaglavlje, 12 meseci', () => {
    expect(grid[0]).toEqual([2031])
    expect(grid[1]).toEqual(['Mesec', 'Struja', null, null, 'Voda', null, null])
    expect(grid[2]).toEqual([null, 'Plaćen Iznos', 'Dugovanje', 'Datum', 'Plaćen Iznos', 'Dugovanje', 'Datum'])
    expect(grid[3]).toEqual(['Januar', 3000, null, '14.1.2031.', null, null, null])
    expect(grid).toHaveLength(15)
  })

  it('izvezena tabela se može ponovo uvesti istim uvozom iz Excel-a', () => {
    const back = parseRacuniXlsx({ 'Računi Valjevo': grid })
    expect(back.map((b) => [b.utility, b.period, b.amount_paid, b.paid_on])).toEqual([
      ['Struja', '2031-01-01', 300000, '2031-01-14'], ['Voda', '2031-02-01', 120050, '2031-02-20']])
  })
})
