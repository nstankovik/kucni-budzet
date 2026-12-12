import type { Report } from './report'

export async function exportXlsx(report: Report, filename: string) {
  const XLSX = await import('xlsx')
  const P = report.periodKind
  const n = (para: number) => para / 100
  const rows: (string | number | null)[][] = [['Stavka', P, `${P} SPLY`, 'Δ', 'Δ %', 'YTD', 'YTD SPLY', 'Δ', 'Δ %']]
  const push = (name: string, c: Report['totals']['expense']) => rows.push([name, n(c.cur), n(c.py), n(c.delta), c.deltaPct, n(c.ytd), n(c.ytdPy), n(c.ytdDelta), c.ytdDeltaPct])
  for (const g of report.groups) { push(g.label, g.cols); for (const r of g.rows) push(r.name, r.cols) }
  push('Ukupno rashodi', report.totals.expense)
  if (report.showIncome) push('Rezultat', report.totals.result)
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!cols'] = [{ wch: 32 }, ...Array(8).fill({ wch: 14 })]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Izveštaj')
  XLSX.writeFile(wb, filename)
}
