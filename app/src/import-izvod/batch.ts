// Uvoz više izvoda odjednom: hronološki, jedan po jedan, sa istim pravilima kao pojedinačni uvoz.
import { supabase } from '../lib/supabase'
import { must } from '../lib/useAsync'
import { parseStatement } from './parse'
import { commitImport, prepareImport, readPdf, type Review } from './commitImport'

export type BatchItem = {
  name: string; bytes: Uint8Array
  kind?: string; currency?: string; number?: number; from?: string; to?: string; count?: number
  state: 'ceka' | 'radi' | 'uvezeno' | 'postoji' | 'greska'
  message?: string
}

/** Čita zaglavlja i ređa izvode po periodu (dinarski pre deviznog u istom mesecu). */
export async function readBatch(files: { name: string; bytes: Uint8Array }[]): Promise<BatchItem[]> {
  const items: BatchItem[] = []
  for (const f of files) {
    try {
      const s = parseStatement(await readPdf(f.bytes))
      items.push({ ...f, kind: s.kind, currency: s.currency, number: s.number, from: s.from, to: s.to, count: s.txns.length, state: 'ceka' })
    } catch (e) { items.push({ ...f, state: 'greska', message: `Nije AIK izvod ili se ne može pročitati: ${(e as Error).message}` }) }
  }
  const rsdFirst = (x: BatchItem) => (x.currency === 'RSD' ? 0 : 1)
  return items.sort((a, b) => (a.from ?? '9').localeCompare(b.from ?? '9') || rsdFirst(a) - rsdFirst(b))
}

/** Kartice sa izvoda kojih nema u aplikaciji dodaju se sa nepoznatim vlasnikom (vlasnik se upisuje u Podešavanjima). */
async function attachUnknownCards(r: Review, known: Map<string, number>): Promise<string[]> {
  const added: string[] = []
  for (const row of r.rows) {
    const c4 = row.t.card4
    if (!c4 || row.card_id != null) continue
    if (!known.has(c4)) {
      const { id } = must(await supabase.from('cards').insert({ last4: c4, brand: 'Kartica', holder_name: 'Nepoznat vlasnik' }).select('id').single()) as { id: number }
      known.set(c4, id); added.push(c4)
    }
    row.card_id = known.get(c4)!
  }
  return added
}

export async function runBatch(items: BatchItem[], onUpdate: (i: number, patch: Partial<BatchItem>) => void): Promise<{ newCards: string[] }> {
  const cards = must(await supabase.from('cards').select('id, last4')) as { id: number; last4: string }[]
  const known = new Map(cards.map((c) => [c.last4, c.id]))
  const newCards: string[] = []
  for (let i = 0; i < items.length; i++) {
    if (items[i].state !== 'ceka') continue
    onUpdate(i, { state: 'radi' })
    try {
      const review = await prepareImport(items[i].bytes)
      if (!review.totals.ok) { onUpdate(i, { state: 'greska', message: 'Zbir se ne slaže; izvod nije uvezen.' }); continue }
      newCards.push(...await attachUnknownCards(review, known))
      const s = await commitImport(review)
      onUpdate(i, { state: 'uvezeno', message: `${s.inserted} novih, ${s.merged} spojeno, ${s.skipped} već postoji` })
    } catch (e) {
      const msg = (e as Error).message
      onUpdate(i, msg.startsWith('Već uvezen') ? { state: 'postoji', message: 'Već uvezen' } : { state: 'greska', message: msg })
    }
  }
  return { newCards }
}
