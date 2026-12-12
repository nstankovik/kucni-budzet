// Stanje računa na kraju izabranog dana, iz uvezenih izvoda (bez pristupa bazi).
export type StatementInfo = { id: number; account_id: number; number: number; from: string; to: string; opening: number; closing: number }
export type BookedLine = { statement_id: number; day: string; para: number }
export type Balance = {
  para: number | null
  /** izvod: dan je unutar izvoda · posle: posle izvoda (poslednje poznato stanje) · pre: pre prvog izvoda · nepotpun: izvod nije ceo uvezen */
  status: 'izvod' | 'posle' | 'pre' | 'nepotpun'
  statementNumber?: number; asOf?: string; diff?: number
}

export function balanceAt(statements: StatementInfo[], lines: BookedLine[], accountId: number, day: string): Balance {
  const own = statements.filter((s) => s.account_id === accountId && s.from <= day).sort((a, b) => (a.from < b.from ? -1 : 1))
  const s = own.at(-1)
  if (!s) return { para: null, status: 'pre' }
  if (s.to < day) return { para: s.closing, status: 'posle', statementNumber: s.number, asOf: s.to }
  const mine = lines.filter((l) => l.statement_id === s.id)
  const para = s.opening + mine.filter((l) => l.day <= day).reduce((x, l) => x + l.para, 0)
  const diff = s.closing - (s.opening + mine.reduce((x, l) => x + l.para, 0))
  return diff === 0 ? { para, status: 'izvod', statementNumber: s.number } : { para, status: 'nepotpun', statementNumber: s.number, diff }
}

const addDay = (iso: string) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + 1); return d.toLocaleDateString('sv-SE') }

/** Stanje na kraju svakog dana u periodu; dani pre prvog izvoda se izostavljaju. */
export function dailyBalances(statements: StatementInfo[], lines: BookedLine[], accountId: number, from: string, to: string) {
  const out: { day: string; para: number }[] = []
  for (let d = from; d <= to; d = addDay(d)) {
    const b = balanceAt(statements, lines, accountId, d)
    if (b.para != null) out.push({ day: d, para: b.para })
  }
  return out
}

/** Kurs (RSD za 1 jedinicu valute) iz poslednje stavke deviznog izvoda do tog dana; null ako ga nema. */
export function rateAt(lines: (BookedLine & { rsd: number })[], statementIds: number[], day: string): number | null {
  const ids = new Set(statementIds)
  const l = lines.filter((x) => ids.has(x.statement_id) && x.day <= day && x.para !== 0 && x.rsd !== x.para).sort((a, b) => (a.day < b.day ? -1 : 1)).at(-1)
  return l ? l.rsd / l.para : null
}
