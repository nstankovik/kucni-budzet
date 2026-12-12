// Izmišljeni redovi izvoda u istom rasporedu kao AIK PDF (x/y kao iz pdf.js). Bez ličnih podataka.
import type { Line } from '../../src/import-izvod/pdfLines'

type Entry = { rb: number; date: string; label: string; amount: string; amountX?: number; balance: string; lines: string[]; rekl: string; obrada?: string }

export function dinarski(o: { opening: string; closing: string; entries: Entry[]; cheques?: [string, string][] }): Line[] {
  const lines: Line[] = []
  let y = 800
  const push = (items: [number, string][]) => { lines.push({ page: 1, y, items: items.map(([x, str]) => ({ x, str })), text: items.map((i) => i[1]).join(' ') }); y -= 12 }
  push([[20, 'IZVOD BROJ 2']])
  push([[20, 'Od: 01.02.2031 - 28.02.2031']])
  push([[20, 'Račun: 000-0000000000000-00'], [400, 'Potražuje'], [460, 'Duguje'], [520, 'Stanje:']])
  for (const e of o.entries) {
    push([[20, `${e.rb}.`], [52, e.date], [115, e.label], [e.amountX ?? 423, e.amount], [502, e.balance]])
    for (const l of e.lines) push([[53, l]])
    push([[48, 'Poziv za reklamaciju:'], [120, e.rekl]])
    push([[71, 'Datum obrade:'], [153, e.obrada ?? `${e.date.slice(0, 6)}20${e.date.slice(6)}`]])
  }
  push([[21, 'UKUPNO ZA IZVOD'], [398, 'Ukupno potr.'], [502, 'Ukupno dugu.']])
  push([[141, 'Prethodno stanje:'], [271, o.opening]])
  push([[157, 'Novo stanje:'], [269, o.closing]])
  if (o.cheques) {
    push([[20, 'NEREALIZOVANI ČEKOVI'], [536, String(o.cheques.length)]])
    for (let i = 0; i < o.cheques.length; i += 2) {
      const row: [number, string][] = [[18, o.cheques[i][0]], [63, o.cheques[i][1]]]
      if (o.cheques[i + 1]) row.push([197, o.cheques[i + 1][0]], [242, o.cheques[i + 1][1]])
      push(row)
    }
  }
  return lines
}

type DevEntry = { rb: number; eur: string; side?: 'D' | 'P'; rsd: string; val: string; obr: string; nbs?: string; nalog: string; opis: string }

export function devizni(o: { opening: string; closing: string; entries: DevEntry[] }): Line[] {
  const lines: Line[] = []
  let y = 800
  const push = (items: [number, string][]) => { lines.push({ page: 1, y, items: items.map(([x, str]) => ({ x, str })), text: items.map((i) => i[1]).join(' ') }); y -= 12 }
  push([[17, 'DEVIZNI IZVOD BROJ 10']])
  push([[17, 'Od: 01.11.2031 - 30.11.2031']])
  push([[19, 'Valuta: EUR']])
  push([[19, 'Račun: 000000000000000000 / IBAN RS00000000000000000000']])
  for (const e of o.entries) {
    push([[417, 'Duguje'], [515, 'Potražuje']])
    push([[21, `${e.rb}.`], [e.side === 'P' ? 490 : 392, e.eur], [e.side === 'P' ? 520 : 422, 'EUR']])
    push([[396, e.rsd]])
    push([[41, 'Dat.val:'], [67, e.val]])
    push([[40, 'Dat.obr:'], [68, e.obr]])
    push(e.nbs ? [[66, 'NBS:'], [88, e.nbs]] : [[66, 'NBS:']])
    push([[61, 'Nalog:'], [88, `${e.nalog} Inst:`]])
    push([[24, e.opis]])
  }
  push([[21, 'UKUPNO ZA IZVOD'], [400, 'Dug.promet'], [500, 'Pot.promet']])
  push([[141, 'Prethodno stanje:'], [271, o.opening]])
  push([[157, 'Novo stanje:'], [269, o.closing]])
  return lines
}
