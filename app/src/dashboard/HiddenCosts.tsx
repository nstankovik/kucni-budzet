import { formatRSD } from '../lib/money'
import type { Report } from './report'

export function HiddenCosts({ report, fx }: { report: Report; fx: { cur: number; ytd: number } | null }) {
  const row = (name: string) => report.groups.flatMap((g) => g.rows).find((r) => r.name === name)?.cols
  const items: [string, { cur: number; ytd: number } | undefined | null][] = [
    ['Bankarske naknade', row('Bankarske naknade')], ['Trošak konverzije deviza', fx], ['Pretplate i aplikacije', row('Pretplate i aplikacije')],
  ]
  return (
    <section className="card p-3" aria-label="Skriveni troškovi">
      <h2 className="mb-2 font-semibold">Skriveni troškovi</h2>
      <ul className="space-y-1.5 text-sm">
        {items.filter(([, v]) => v !== null).map(([n, v]) => (
          <li key={n} className="flex items-baseline justify-between gap-2">
            <span>{n}</span>
            <span className="num"><strong>{formatRSD(v?.cur ?? 0)}</strong><span className="ml-2 text-xs text-slate-500">YTD {formatRSD(v?.ytd ?? 0)}</span></span>
          </li>
        ))}
      </ul>
    </section>
  )
}
