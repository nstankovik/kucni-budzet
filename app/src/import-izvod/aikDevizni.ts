// AIK Banka, devizni izvod (Asseco). Strana se određuje po x poziciji kolona „Duguje“ / „Potražuje“.
import type { Line } from './pdfLines'
import type { ParsedStatement, ParsedTxn } from './types'
import { AMOUNT_RE, amount, date, isNoise } from './util'

function find(lines: Line[], re: RegExp): RegExpMatchArray {
  for (const l of lines) { const m = l.text.match(re); if (m) return m }
  throw new Error(`Izvod nema očekivani podatak (${re.source})`)
}
function numberOn(lines: Line[], label: string): number {
  const line = lines.find((l) => l.text.includes(label))
  const item = line?.items.find((i) => AMOUNT_RE.test(i.str))
  if (!item) throw new Error(`Izvod nema „${label}“`)
  return amount(item.str)
}

export function parseDevizni(lines: Line[]): ParsedStatement {
  const number = Number(find(lines, /DEVIZNI IZVOD BROJ (\d+)/)[1])
  const [, from, to] = find(lines, /Od: (\d{2}\.\d{2}\.\d{4}) - (\d{2}\.\d{2}\.\d{4})/)
  const currency = find(lines, /Valuta: (\w{3})/)[1]
  if (currency !== 'EUR') throw new Error(`Valuta ${currency} nije podržana`)
  const account = find(lines, /Račun: (\d+)/)[1]
  const opening = numberOn(lines, 'Prethodno stanje:')
  const closing = numberOn(lines, 'Novo stanje:')

  const end = lines.findIndex((l) => l.text.startsWith('UKUPNO ZA IZVOD'))
  const body = lines.slice(0, end < 0 ? lines.length : end)
  const txns: ParsedTxn[] = []
  let header = { duguje: 417, potrazuje: 515 }
  let cur: (ParsedTxn & { nbs?: string }) | null = null
  let expectRsd = false

  for (const line of body) {
    const items = line.items
    const d = items.find((i) => i.str === 'Duguje'); const p = items.find((i) => i.str === 'Potražuje')
    if (d && p) { header = { duguje: d.x, potrazuje: p.x }; continue }
    if (items.length && /^\d+\.$/.test(items[0].str) && items.some((i) => AMOUNT_RE.test(i.str))) {
      const amt = items.find((i) => AMOUNT_RE.test(i.str))!
      const credit = amt.x > (header.duguje + header.potrazuje) / 2
      const para = amount(amt.str) * (credit ? 1 : -1)
      cur = { rb: Number(items[0].str.slice(0, -1)), date: '', para, paraRsd: 0, kind: 'ostalo', dedupeKey: '' }
      txns.push(cur); expectRsd = true
      continue
    }
    if (!cur || isNoise(line.text)) continue
    if (expectRsd && items.length === 1 && AMOUNT_RE.test(items[0].str)) {
      cur.paraRsd = Math.abs(amount(items[0].str)) * Math.sign(cur.para); expectRsd = false; continue
    }
    expectRsd = false
    const text = line.text
    if (text.startsWith('Dat.val:')) cur.date = date(items[items.length - 1].str)
    else if (text.startsWith('Dat.obr:')) cur.processed = date(items[items.length - 1].str)
    else if (text.startsWith('NBS:')) {
      const v = text.slice(4).trim()
      if (v.includes('naknad')) cur.kind = 'naknada'
      else if (v.includes('po karticama')) cur.kind = 'kartica'
    } else if (text.startsWith('Nalog:')) {
      cur.nalog = text.slice(6).split('Inst')[0].trim()
      cur.dedupeKey = `aik:eur:${cur.nalog}`
    } else if (text.startsWith('/')) {
      cur.description = text.slice(1).replace(/\s+/g, ' ').trim()
      if (/strane valute|kupoprodaja efektive/i.test(cur.description)) cur.kind = 'konverzija'
      else if (cur.kind === 'kartica' || cur.kind === 'naknada') cur.counterparty = cur.description.split('\\')[0]
    }
  }
  for (const t of txns) {
    if (!t.dedupeKey) throw new Error(`Stavka ${t.rb} nema broj naloga`)
    if (!t.date) throw new Error(`Stavka ${t.rb} nema datum valute`)
  }
  return { kind: 'devizni', number, from: date(from), to: date(to), account, currency: 'EUR', opening, closing, txns, outstandingCheques: [] }
}
