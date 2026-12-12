import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { pdfLines } from '../src/import-izvod/pdfLines'
import { parseStatement } from '../src/import-izvod/parse'

const ROOT = new URL('../../data/', import.meta.url).pathname
const GOLDEN = ROOT + 'golden/'
const norm = (s: string | null | undefined) => (s == null ? null : s.replace(/\s+/g, ' ').trim())
const files = existsSync(GOLDEN) ? readdirSync(GOLDEN).filter((f) => f.endsWith('.json') && existsSync(ROOT + 'izvodi/' + f.replace('.json', '.pdf'))) : []

describe.skipIf(files.length === 0)('kontrola parsera prema Python referenci', () => {
  let ok = 0, txCount = 0
  it.each(files)('%s', async (file) => {
    const golden = JSON.parse(readFileSync(GOLDEN + file, 'utf8'))
    const lines = await pdfLines(new Uint8Array(readFileSync(ROOT + 'izvodi/' + file.replace('.json', '.pdf'))), pdfjs)
    const s = parseStatement(lines)
    expect({ kind: s.kind, number: s.number, from: s.from, to: s.to, currency: s.currency, opening: s.opening, closing: s.closing })
      .toEqual({ kind: golden.kind, number: golden.number, from: golden.from, to: golden.to, currency: golden.currency, opening: golden.opening, closing: golden.closing })
    expect(s.txns).toHaveLength(golden.txns.length)
    s.txns.forEach((t, i) => {
      const g = golden.txns[i]
      expect({ rb: t.rb, date: t.date, para: t.para, paraRsd: t.paraRsd, kind: t.kind, card4: t.card4 ?? null,
        chequeNumber: t.chequeNumber ?? null, counterparty: norm(t.counterparty), description: norm(t.description), dedupeKey: t.dedupeKey }, `${file} #${g.rb}`)
        .toEqual(g)
    })
    ok += 1; txCount += s.txns.length
    if (ok === files.length) console.log(`${ok}/${files.length} izvoda poklapa se sa referencom (${txCount} transakcija)`)
  }, 30_000)
})
