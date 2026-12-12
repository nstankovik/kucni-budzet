// Čita Računi.xlsx (listovi „Računi Valjevo“ i „Računi Vranje“): godišnji blokovi sa zaglavljem „Mesec“.
import { billStatus, type BillStatus } from '../bills/status'
import { normalizeAmount, normalizeDate, normalizeMonth } from './normalize'

export type ExcelBill = {
  sheet: string; location_id: number; utility: string; kind: 'grupa' | 'kolona' | 'dodatno'; period: string
  amount_due: number | null; amount_paid: number | null; paid_on: string | null; currency: 'RSD' | 'EUR'; status: BillStatus
  category: string; payee: string | null; flags: string[]
}
export type ParseResult = ExcelBill[] & { notes?: string[] }

const SKIP = new Set(['Mesec', 'Suma', 'Iznos', 'Datum'])

export function categoryFor(name: string): string {
  const n = name.toLowerCase()
  if (n.startsWith('struja')) return 'Struja'
  if (/vidrak|komrad|đubr/.test(n)) return 'Đubre'
  if (n.startsWith('voda')) return 'Voda'
  if (/sbb|internet|jotel|telekom/.test(n)) return 'Internet i TV'
  if (/toplana|ogrev|drva/.test(n)) return 'Grejanje'
  if (n.startsWith('mobilni')) return 'Mobilni telefon'
  if (/održavanje|upravnik/.test(n)) return 'Održavanje zgrade'
  if (n.startsWith('registracija')) return 'Registracija auta'
  if (/porez|sud /.test(n)) return 'Porezi, takse, putarine'
  if (/studij/.test(n)) return 'Deca i obrazovanje'
  return 'Za razvrstavanje'
}

function payeeFor(name: string, location: number): string | null {
  const n = name.toLowerCase()
  if (n.startsWith('struja')) return 'EPS AD Beograd'
  if (n.startsWith('vidrak')) return 'JKP Vidrak'
  if (n.startsWith('komrad')) return 'JKP Komrad'
  if (n.startsWith('voda')) return location === 1 ? 'JKP Vodovod Valjevo' : 'JP Vodovod Vranje'
  if (n.startsWith('sbb')) return 'SBB'
  if (n.startsWith('toplana')) return 'JKP Toplana Valjevo'
  return null
}

const isEmpty = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '')
const pad = (n: number) => String(n).padStart(2, '0')

export function parseRacuniXlsx(sheets: Record<string, unknown[][]>): ParseResult {
  const out: ParseResult = []
  out.notes = []
  for (const [sheet, rows] of Object.entries(sheets)) {
    const location_id = /vranje/i.test(sheet) ? 2 : 1
    let year: number | null = null
    let pending: number | null = null
    let groups: { name: string; col: number }[] = []
    let singles: { name: string; col: number; inherited?: boolean }[] = []
    let triplets: number[] = []
    let blockStart = -1
    let firstMonth = 1
    const blockBills: ExcelBill[] = []
    let inferred = false

    const closeBlock = () => {
      if (!year || !inferred) { blockBills.length = 0; return }
      const years = blockBills.filter((b) => b.paid_on).map((b) => Number(b.paid_on!.slice(0, 4)))
      const majority = years.sort((a, b) => years.filter((y) => y === b).length - years.filter((y) => y === a).length)[0]
      if (majority && majority !== year && majority !== year + 1) blockBills.forEach((b) => b.flags.push('godina?'))
      blockBills.length = 0
    }
    const push = (b: Omit<ExcelBill, 'sheet' | 'location_id' | 'status' | 'category' | 'payee'> & { flags: string[] }) => {
      const bill: ExcelBill = { sheet, location_id, ...b, status: billStatus(b.amount_due, b.amount_paid), category: categoryFor(b.utility), payee: payeeFor(b.utility, location_id) }
      out.push(bill); blockBills.push(bill)
    }

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] ?? []
      const filled = r.filter((c) => !isEmpty(c))
      if (filled.length === 1 && typeof filled[0] === 'number' && filled[0] >= 2020 && filled[0] <= 2040) { pending = filled[0]; continue }
      if (r[0] === 'Mesec') {
        closeBlock()
        inferred = pending === null
        year = pending ?? (year === null ? null : year + 1)
        pending = null
        const sub = rows[i + 1] ?? []
        const prevSingles = singles
        groups = []; singles = []; triplets = []
        r.forEach((h, c) => {
          if (typeof h !== 'string' || SKIP.has(h.trim())) return
          if (sub[c] === 'Plaćen Iznos') groups.push({ name: h.trim(), col: c })
          else if (h.trim() === 'Dodatni troškovi' && r[c + 1] === 'Iznos') triplets.push(c)
          else singles.push({ name: h.trim(), col: c })
        })
        const covered = new Set([...groups.flatMap((g) => [g.col, g.col + 1, g.col + 2]), ...triplets.flatMap((c) => [c, c + 1, c + 2]), ...singles.map((s) => s.col)])
        r.forEach((h, c) => { if (typeof h === 'string' && h.trim() === 'Suma') covered.add(c) })
        for (const s of prevSingles) if (!covered.has(s.col) && isEmpty(r[s.col])) singles.push({ ...s, inherited: true })
        blockStart = i; firstMonth = normalizeMonth(rows[i + 2]?.[0]) ?? 1
        i++ // podzaglavlje
        // dodatni troškovi mogu početi već u redu podzaglavlja
        for (const c of triplets) readTriplet(sub, c)
        continue
      }
      if (year === null || blockStart < 0) continue
      const month = normalizeMonth(r[0])
      if (month) {
        const period = `${year}-${pad(month)}-01`
        for (const g of groups) {
          const paid = normalizeAmount(r[g.col]); const due = normalizeAmount(r[g.col + 1])
          if (!paid && !due) continue
          const flags = [paid?.note, due?.note].filter(Boolean) as string[]
          push({ utility: g.name, kind: 'grupa', period, amount_paid: paid?.para ?? null, amount_due: due?.para ?? null, paid_on: normalizeDate(r[g.col + 2]), currency: 'RSD', flags: [...new Set(flags)] })
        }
        for (const s of singles) {
          const a = normalizeAmount(r[s.col])
          if (!a || a.para === 0) continue
          const flags = [a.note, a.currency === 'EUR' ? 'eur' : undefined, s.inherited ? 'kolona?' : undefined].filter(Boolean) as string[]
          push({ utility: s.name, kind: 'kolona', period, amount_paid: a.para, amount_due: a.para, paid_on: null, currency: a.currency, flags })
        }
      } else if (filled.length && filled.every((c) => typeof c === 'string') && !triplets.some((c) => !isEmpty(r[c]))) {
        out.notes.push(filled.join(' · '))
      }
      for (const c of triplets) readTriplet(r, c)
    }
    closeBlock()

    function readTriplet(r: unknown[], c: number) {
      const name = r[c]
      if (typeof name !== 'string' || isEmpty(name) || SKIP.has(name.trim()) || name.trim() === 'Dodatni troškovi') return
      const a = normalizeAmount(r[c + 1])
      if (!a || year === null) return
      const d = r[c + 2]
      const date = normalizeDate(d)
      const m = normalizeMonth(d)
      const period = date ? `${date.slice(0, 7)}-01` : `${year}-${pad(m ?? firstMonth)}-01`
      const flags = [a.note, a.currency === 'EUR' ? 'eur' : undefined].filter(Boolean) as string[]
      push({ utility: name.trim(), kind: 'dodatno', period, amount_paid: a.para, amount_due: a.para, paid_on: date, currency: a.currency, flags })
    }
  }
  return out
}
