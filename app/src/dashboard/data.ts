import { supabase } from '../lib/supabase'
import { must } from '../lib/useAsync'
import { toPara } from '../lib/money'
import type { ReportLine } from './report'

/** Supabase vraća najviše 1000 redova po pozivu, pa se čita u stranicama.
 *  Stranice moraju imati potpun redosled (ne samo po danu), inače granica stranice preskoči ili ponovi red. */
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const page = must(await build(from, from + 999)) as T[]
    out.push(...page)
    if (page.length < 1000) return out
  }
}

type Raw = { day: string; location_id: number; category_id: number | null; card_id: number | null; kind: string; amount_rsd: string; transaction_id: number | null; bill_id?: number | null; merchant?: string | null }
const toLine = (r: Raw): ReportLine => ({ ...r, amount: toPara(r.amount_rsd) })

export async function loadDashboard(from: string, to: string, isAdmin: boolean) {
  const [expense, income, coverage, unpaid, fx, cheques] = await Promise.all([
    fetchAll<Raw>((a, b) => supabase.from('v_expense_lines').select('day, location_id, category_id, card_id, kind, amount_rsd, transaction_id, bill_id, merchant')
      .gte('day', from).lte('day', to).order('day').order('transaction_id', { nullsFirst: false }).order('bill_id', { nullsFirst: false }).order('location_id').order('category_id').order('amount_rsd').order('kind').order('merchant').range(a, b)),
    isAdmin ? fetchAll<Raw>((a, b) => supabase.from('v_income_lines').select('day, location_id, category_id, card_id, kind, amount_rsd, transaction_id')
      .gte('day', from).lte('day', to).order('day').order('transaction_id').range(a, b)) : Promise.resolve([]),
    supabase.from('coverage_months').select('month').then(must),
    supabase.from('bills').select('amount_due, amount_paid').is('deleted_at', null).in('status', ['neplacen', 'delimicno']).then(must),
    isAdmin ? supabase.from('transactions').select('booked_on, fx_cost_rsd, location_id, card_id').not('fx_cost_rsd', 'is', null).gte('booked_on', from).lte('booked_on', to).then(must) : Promise.resolve([]),
    isAdmin ? supabase.from('statements').select('period_to, outstanding_cheques, bank_accounts!inner(currency)').eq('bank_accounts.currency', 'RSD').lte('period_from', to).order('period_to', { ascending: false }).limit(1).then(must) : Promise.resolve([]),
  ])
  const unpaidRows = unpaid as { amount_due: string | null; amount_paid: string | null }[]
  return {
    expense: expense.map(toLine),
    income: income.map(toLine),
    coverage: new Set((coverage as { month: string }[]).map((m) => m.month)),
    unpaid: { count: unpaidRows.length, para: unpaidRows.reduce((s, b) => s + toPara(b.amount_due) - toPara(b.amount_paid), 0) },
    fx: (fx as { booked_on: string; fx_cost_rsd: string; location_id: number; card_id: number | null }[]).map((f) => ({ day: f.booked_on, para: toPara(f.fx_cost_rsd), location_id: f.location_id, card_id: f.card_id })),
    outstandingCheques: isAdmin ? ((cheques as { outstanding_cheques: unknown[] }[])[0]?.outstanding_cheques.length ?? 0) : null,
  }
}
export type DashboardData = Awaited<ReturnType<typeof loadDashboard>>
