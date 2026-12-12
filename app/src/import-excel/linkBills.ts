// Pravilo povezivanja računa iz Excel-a sa uplatama sa izvoda (bez pristupa bazi).
export type LinkBill = { key: string; category_id: number; payee_id: number | null; para: number; date: string }
export type LinkTx = { id: number; category_id: number | null; payee_id: number | null; para: number; date: string }

const DAY = 86_400_000
const TOLERANCE = 100 // 1 RSD
const MAX_DAYS = 20
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY

/** Račun ↔ uplata: ista kategorija ili primalac, iznos ±1 RSD, datum ±20 dana; više kandidata = ostaje nepovezano. */
export function linkBills(bills: LinkBill[], txs: LinkTx[]): Map<string, number> {
  const used = new Set<number>()
  const out = new Map<string, number>()
  for (const b of bills) {
    const c = txs.filter((t) => !used.has(t.id)
      && (t.category_id === b.category_id || (b.payee_id != null && t.payee_id === b.payee_id))
      && Math.abs(Math.abs(t.para) - b.para) <= TOLERANCE && days(t.date, b.date) <= MAX_DAYS)
    if (c.length === 1) { out.set(b.key, c[0].id); used.add(c[0].id) }
  }
  return out
}

