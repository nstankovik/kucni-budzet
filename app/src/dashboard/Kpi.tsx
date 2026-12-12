import { formatRSD } from '../lib/money'

function Delta({ pct, goodWhenUp }: { pct: number | null; goodWhenUp: boolean }) {
  if (pct === null) return <span className="text-slate-400">—</span>
  const up = pct > 0
  const good = pct === 0 ? null : up === goodWhenUp
  return (
    <span className={good === null ? 'text-slate-500' : good ? 'text-emerald-700' : 'text-red-700'}>
      <span aria-hidden>{pct === 0 ? '→' : up ? '▲' : '▼'}</span> {Math.abs(pct).toLocaleString('sr-Latn-RS')} %
    </span>
  )
}

export function Kpi({ name, value, unit = 'RSD', note, pct, goodWhenUp = false }: {
  name: string; value: string | number; unit?: string; note?: string; pct?: number | null; goodWhenUp?: boolean
}) {
  return (
    <div role="group" aria-label={name} className="card p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{name}</p>
      <p className="num mt-1 break-words text-lg font-semibold sm:text-xl">{typeof value === 'number' ? formatRSD(value) : value}{unit && <span className="ml-1 text-xs font-normal text-slate-400">{unit}</span>}</p>
      <p className="num mt-0.5 text-xs text-slate-500">{note}{pct !== undefined && <> · <Delta pct={pct} goodWhenUp={goodWhenUp} /></>}</p>
    </div>
  )
}
export { Delta }
