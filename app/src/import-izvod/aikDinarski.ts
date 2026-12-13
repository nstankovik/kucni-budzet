// AIK Banka, dinarski izvod (Asseco). Strana stavke se određuje iz promene kolone „Stanje“.
import type { Line } from './pdfLines'
import type { ParsedStatement, ParsedTxn, TxKind } from './types'
import { AMOUNT_RE, amount, date, isNoise } from './util'

const ENTRY_RB = /^\d+\.$/
const ENTRY_DATE = /^\d{2}\.\d{2}\.\d{2}$/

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

type Draft = { t: ParsedTxn; rest: string[]; label: string }

export function parseDinarski(lines: Line[]): ParsedStatement {
  const number = Number(find(lines, /(?<!DEVIZNI )IZVOD BROJ (\d+)/)[1])
  const [, from, to] = find(lines, /Od: (\d{2}\.\d{2}\.\d{4}) - (\d{2}\.\d{2}\.\d{4})/)
  const account = find(lines, /Račun: ([\d-]+)/)[1]
  const opening = numberOn(lines, 'Prethodno stanje:')
  const closing = numberOn(lines, 'Novo stanje:')

  const end = lines.findIndex((l) => l.text.startsWith('UKUPNO ZA IZVOD'))
  const body = lines.slice(0, end < 0 ? lines.length : end)
  const drafts: Draft[] = []
  let prev = opening
  let cur: Draft | null = null

  for (const line of body) {
    const items = line.items
    if (items.length && ENTRY_RB.test(items[0].str) && items.some((i) => ENTRY_DATE.test(i.str))) {
      const nums = items.filter((i) => AMOUNT_RE.test(i.str))
      if (nums.length < 2) throw new Error(`Stavka ${items[0].str} nema iznos i stanje`)
      const rb = Number(items[0].str.slice(0, -1))
      const shown = amount(nums[nums.length - 2].str)
      const balance = amount(nums[nums.length - 1].str)
      const delta = balance - prev
      prev = balance
      if (Math.abs(Math.abs(delta) - Math.abs(shown)) > 1) {
        throw new Error(`Izvod: stavka ${rb}: iznos ${nums[nums.length - 2].str} ne odgovara promeni stanja (${delta / 100})`)
      }
      const label = items.find((i) => /^(Kartica|Nalog|Ček)\s*:/.test(i.str))?.str ?? ''
      cur = { label, rest: [], t: { rb, date: date(items.find((i) => ENTRY_DATE.test(i.str))!.str), para: delta, paraRsd: delta, kind: 'ostalo', dedupeKey: '' } }
      drafts.push(cur)
      continue
    }
    if (!cur || isNoise(line.text)) continue
    const text = line.text
    if (text.startsWith('Poziv za reklamaciju:')) cur.t.dedupeKey = `aik:rsd:${text.slice('Poziv za reklamaciju:'.length).trim()}`
    else if (text.startsWith('Datum obrade:') || text.startsWith('Datum prijema')) cur.t.processed = date(items[items.length - 1].str)
    else if (text.startsWith('Iznos transakcije:')) continue
    else cur.rest.push(text.replace(/\s+/g, ' ').trim())
  }

  const txns = drafts.map(({ t, rest, label }) => {
    const value = label.split(':').slice(1).join(':').trim()
    let kind: TxKind = 'ostalo'
    if (label.startsWith('Kartica')) { kind = 'kartica'; const last = value.slice(-4); if (/^\d{4}$/.test(last)) t.card4 = last; t.counterparty = rest[0] }
    else if (label.startsWith('Nalog')) { kind = 'nalog'; t.nalog = value; t.counterparty = rest[0]; t.description = rest.slice(1).join(' ') || undefined }
    else {
      t.description = rest.join(' ') || undefined
      if (label.startsWith('Ček')) { kind = 'cek'; t.chequeNumber = t.description?.match(/po ceku: (\d+)/)?.[1] ?? value }
      else if (t.description && /strane valute|kupoprodaja efektive/i.test(t.description)) kind = 'konverzija'
      else if (t.description && (t.description.startsWith('Naknada') || t.description.includes('blankete'))) kind = 'naknada'
    }
    t.kind = kind
    if (!t.dedupeKey) throw new Error(`Stavka ${t.rb} nema „Poziv za reklamaciju“`)
    return t
  })

  const outstandingCheques: ParsedStatement['outstandingCheques'] = []
  const ci = lines.findIndex((l) => l.text.startsWith('NEREALIZOVANI ČEKOVI'))
  if (ci >= 0) {
    for (const l of lines.slice(ci + 1)) {
      if (isNoise(l.text)) continue
      const strs = l.items.map((i) => i.str)
      if (!strs.length || !ENTRY_DATE.test(strs[0])) break
      for (let i = 0; i + 1 < strs.length; i += 2) {
        if (ENTRY_DATE.test(strs[i]) && /^\d+$/.test(strs[i + 1])) outstandingCheques.push({ issuedOn: date(strs[i]), number: strs[i + 1] })
      }
    }
  }

  return { kind: 'dinarski', number, from: date(from), to: date(to), account, currency: 'RSD', opening, closing, txns, outstandingCheques }
}
