// Pretvara tekst PDF-a (pdf.js) u redove: komadi sa sličnom visinom (±3 pt) čine jedan red, sortirani po x.
export type Line = { page: number; y: number; items: { x: number; str: string }[]; text: string }

type PdfJs = { getDocument: (src: { data: Uint8Array; useSystemFonts?: boolean; isEvalSupported?: boolean }) => { promise: Promise<PdfDoc> } }
type PdfDoc = { numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: unknown[] }> }> }
type TextItem = { str: string; transform: number[] }

const TOLERANCE = 3

export async function pdfLines(data: Uint8Array, pdfjs: PdfJs): Promise<Line[]> {
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise
  const out: Line[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent()
    const items = (content.items as TextItem[])
      .filter((it) => typeof it.str === 'string' && it.str.trim() !== '')
      .map((it) => ({ x: it.transform[4], y: it.transform[5], str: it.str.trim() }))
      .sort((a, b) => b.y - a.y || a.x - b.x)
    let current: Line | null = null
    for (const it of items) {
      if (!current || Math.abs(current.y - it.y) > TOLERANCE) {
        current = { page: p, y: it.y, items: [], text: '' }
        out.push(current)
      }
      current.items.push({ x: it.x, str: it.str })
    }
  }
  for (const l of out) { l.items.sort((a, b) => a.x - b.x); l.text = l.items.map((i) => i.str).join(' ') }
  return out
}
