import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { parseRacuniXlsx, type ExcelBill } from '../src/import-excel/parseRacuniXlsx'

const XLSX = createRequire(import.meta.url)('xlsx') as typeof import('xlsx')
const FILE = new URL('../../data/Racuni.xlsx', import.meta.url).pathname
const GOLDEN = new URL('../../data/golden/racuni.json', import.meta.url).pathname

function sheetsFrom(rows: Record<string, unknown[][]>) { return rows }

describe('parseRacuniXlsx (izmišljena tabela)', () => {
  const sheets = sheetsFrom({
    'Računi Valjevo': [
      [2031],
      ['Mesec', 'Struja', null, null, 'Voda', null, null, 'Suma', 'Dodatni troškovi', 'Iznos', 'Datum'],
      [null, 'Plaćen Iznos', 'Dugovanje', 'Datum', 'Plaćen Iznos', 'Dugovanje', 'Datum', null, 'Ogrev-drva', '400Eur', 'Avgust'],
      ['Oktobar', 3000, 'NA', new Date(2031, 9, 14), '964+565', 964, '14.10.31.', '=SUM(B4,E4)', 'Registracija auta', 32000, new Date(2031, 5, 1)],
      ['Mesec', 'Struja', null, null, 'Voda', null, null, 'Registracija auta'],
      [null, 'Plaćen Iznos', 'Dugovanje', 'Datum', 'Plaćen Iznos', 'Dugovanje', 'Datum', null],
      ['Januar', '3.204,04 ', '3.204,04 ', '14.1.2032.', null, -1291, null, 15000],
      [null, null, null, null, 'Održavanje zgrade 000-0000000000001-00'],
    ],
  })
  const bills = parseRacuniXlsx(sheets)
  const find = (o: Partial<ExcelBill>) => bills.filter((b) => Object.entries(o).every(([k, v]) => (b as Record<string, unknown>)[k] === v))

  it('pravi račun iz grupe od tri kolone sa datumom plaćanja', () => {
    expect(find({ utility: 'Struja', period: '2031-10-01' })[0]).toMatchObject({ location_id: 1, amount_paid: 300000, amount_due: null, paid_on: '2031-10-14', category: 'Struja', payee: 'EPS AD Beograd' })
  })

  it('označava zbir', () => {
    expect(find({ utility: 'Voda', period: '2031-10-01' })[0]).toMatchObject({ amount_paid: 152900, flags: ['zbir'] })
  })

  it('zaključuje godinu bloka bez oznake kao prethodnu + 1', () => {
    expect(find({ utility: 'Struja', period: '2032-01-01' })[0]).toMatchObject({ amount_paid: 320404, paid_on: '2032-01-14' })
  })

  it('prepoznaje preplatu', () => {
    expect(find({ utility: 'Voda', period: '2032-01-01' })[0]).toMatchObject({ amount_due: -129100, status: 'preplata' })
  })

  it('čita pojedinačne kolone kao povremene troškove', () => {
    expect(find({ utility: 'Registracija auta', period: '2032-01-01' })[0]).toMatchObject({ amount_paid: 1500000, category: 'Registracija auta' })
  })

  it('čita dodatne troškove sa nazivom, iznosom i mesecom, uključujući evre', () => {
    expect(find({ utility: 'Ogrev-drva' })[0]).toMatchObject({ period: '2031-08-01', amount_paid: 40000, currency: 'EUR', flags: ['eur'], category: 'Grejanje' })
    expect(find({ utility: 'Registracija auta', period: '2031-06-01' })[0]).toMatchObject({ amount_paid: 3200000 })
  })

  it('preskače kolonu Suma', () => {
    expect(find({ utility: 'Suma' })).toHaveLength(0)
  })
})

describe.skipIf(!existsSync(FILE) || !existsSync(GOLDEN))('parseRacuniXlsx (prava tabela)', () => {
  const wb = XLSX.read(readFileSync(FILE), { cellDates: true })
  const sheets = Object.fromEntries(wb.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: true, defval: null })]))
  const bills = parseRacuniXlsx(sheets)

  it('zbir plaćenih iznosa po listu i godini jednak je referenci', () => {
    const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as Record<string, { paid: number; count: number }>
    for (const [key, g] of Object.entries(golden)) {
      const [sheet, year] = key.split('|')
      const group = bills.filter((b) => b.sheet === sheet && b.period.startsWith(year) && b.kind === 'grupa')
      expect({ key, paid: group.reduce((s, b) => s + (b.amount_paid ?? 0), 0), count: group.length }).toEqual({ key, paid: g.paid, count: g.count })
    }
  })

  it('zaključuje 2024. za Valjevo blok bez oznake godine', () => {
    expect(bills.some((b) => b.sheet === 'Računi Valjevo' && b.period === '2024-04-01' && b.utility === 'Struja' && b.amount_paid === 519801)).toBe(true)
  })

  it('označava red u evrima', () => {
    expect(bills.some((b) => b.currency === 'EUR' && b.flags.includes('eur'))).toBe(true)
  })
})
