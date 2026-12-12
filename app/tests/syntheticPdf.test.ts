import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { pdfLines } from '../src/import-izvod/pdfLines'
import { parseStatement } from '../src/import-izvod/parse'
import { checkTotals } from '../src/import-izvod/reconcile'
it('čita izmišljeni AIK izvod za E2E testove', async () => {
  const s = parseStatement(await pdfLines(new Uint8Array(readFileSync(new URL('../../e2e/fixtures/izvod-sinteticki.pdf', import.meta.url))), pdfjs))
  expect(checkTotals(s).ok).toBe(true)
  expect(s.txns.map((t) => [t.kind, t.para, t.card4 ?? t.chequeNumber ?? t.counterparty])).toEqual([
    ['kartica', -250000, '1682'], ['cek', -500000, '77770001'], ['nalog', 10000000, 'ZA PRIMER DOO, BANKA AD'],
    ['nalog', -353826, 'EPS AD Beograd'], ['kartica', -120000, '6429'], ['kartica', -80000, '6429']])
  expect(s.outstandingCheques).toHaveLength(2)
})
