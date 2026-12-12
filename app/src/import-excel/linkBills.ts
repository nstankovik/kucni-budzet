// Pravilo povezivanja računa sa uplatama sa izvoda (bez pristupa bazi). Koriste ga uvoz Excel-a i ručni/skenirani računi.
export type LinkBill = { key: string; category_id: number; payee_id: number | null; para: number; date: string; ref?: string | null }
export type LinkTx = { id: number; category_id: number | null; payee_id: number | null; para: number; date: string; text?: string | null }

const DAY = 86_400_000
const TOLERANCE = 100 // 1 RSD
const MAX_DAYS = 20
const REF_DAYS = 60
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY

/** Da li tekst uplate sadrži poziv na broj (bar 6 cifara; razmaci i crtice se zanemaruju). */
export function refIn(text: string | null | undefined, ref: string | null | undefined): boolean {
  const r = (ref ?? '').replace(/\D/g, '')
  return r.length >= 6 && !!text && text.replace(/[\s-]/g, '').includes(r)
}

/** Račun ↔ uplata. Prvo poziv na broj (iznos ±1 RSD, ±60 dana); inače ista kategorija ili primalac, ±1 RSD, ±20 dana.
 *  Više kandidata = ostaje nepovezano (ide na listu za usklađivanje). */
export function linkBills(bills: LinkBill[], txs: LinkTx[]): Map<string, number> {
  const used = new Set<number>()
  const out = new Map<string, number>()
  const amountOk = (t: LinkTx, b: LinkBill) => Math.abs(Math.abs(t.para) - b.para) <= TOLERANCE
  for (const b of bills) {
    const free = txs.filter((t) => !used.has(t.id) && amountOk(t, b))
    const byRef = free.filter((t) => refIn(t.text, b.ref) && days(t.date, b.date) <= REF_DAYS)
    const c = byRef.length ? byRef : free.filter((t) => (t.category_id === b.category_id || (b.payee_id != null && t.payee_id === b.payee_id)) && days(t.date, b.date) <= MAX_DAYS)
    if (c.length === 1) { out.set(b.key, c[0].id); used.add(c[0].id) }
  }
  return out
}
