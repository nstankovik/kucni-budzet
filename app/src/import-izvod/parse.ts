import type { Line } from './pdfLines'
import type { ParsedStatement } from './types'
import { parseDinarski } from './aikDinarski'
import { parseDevizni } from './aikDevizni'

export function parseStatement(lines: Line[]): ParsedStatement {
  if (lines.some((l) => l.text.includes('DEVIZNI IZVOD'))) return parseDevizni(lines)
  if (lines.some((l) => /IZVOD BROJ/.test(l.text))) return parseDinarski(lines)
  throw new Error('Ovo nije prepoznat AIK izvod.')
}
