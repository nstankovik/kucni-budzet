// Priprema pregleda i upis uvezenog izvoda. PDF se čita u pregledaču (odluka 2); u bazu idu samo potvrđene stavke.
import { supabase } from '../lib/supabase'
import { must } from '../lib/useAsync'
import { fromPara, toPara } from '../lib/money'
import { pdfLines } from './pdfLines'
import { parseStatement } from './parse'
import { checkTotals } from './reconcile'
import type { ParsedStatement, ParsedTxn } from './types'
import { categorize, type CategorySource } from '../rules/categorize'
import { resolveLocation, type LocationSource } from '../rules/resolveLocation'
import { findMatches, type MatchCtx, type Target } from '../rules/matchExisting'
import type { RuleCtx } from '../rules/types'

export type RowStatus = 'novo' | 'spojeno' | 'postoji' | 'vise'
export type ReviewRow = {
  t: ParsedTxn; status: RowStatus; target?: Target; candidates?: Target[]; selected: boolean; card_id: number | null
  category_id: number; category_source: CategorySource; location_id: number; location_source: LocationSource; needsReview: boolean
  class: 'expense' | 'income' | 'internal'; merchant: string | null; payee_id: number | null
}
export type Review = { statement: ParsedStatement; sha: string; accountId: number | null; rows: ReviewRow[]; totals: { ok: boolean; diff: number }; counterparts: Counterpart[] }
type Counterpart = { id: number; dedupeKey: string; amount_rsd: number; currency: string }

export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function readPdf(bytes: Uint8Array) {
  const pdfjs = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  return pdfLines(bytes.slice(), pdfjs as unknown as Parameters<typeof pdfLines>[1])
}

const shift = (iso: string, days: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + days); return d.toLocaleDateString('sv-SE') }

async function ruleCtx(): Promise<RuleCtx> {
  const [rules, payees, categories, cards] = await Promise.all([
    supabase.from('rules').select('id, pattern, merchant, category_id, location_id, priority, source').is('deleted_at', null).then(must),
    supabase.from('payees').select('id, name, match_pattern, default_category_id, default_location_id').is('deleted_at', null).then(must),
    supabase.from('categories').select('id, name, kind').then(must),
    supabase.from('cards').select('id, last4, default_location_id').then(must),
  ])
  return { rules, payees, categories, cards, zajednicko: 3 } as RuleCtx
}

export async function prepareImport(bytes: Uint8Array): Promise<Review> {
  const sha = await sha256(bytes)
  const seen = must(await supabase.from('statement_files').select('sha256').eq('sha256', sha)) as unknown[]
  if (seen.length) throw new Error('Već uvezen: ovaj fajl je već uvezen.')
  const statement = parseStatement(await readPdf(bytes))
  const totals = checkTotals(statement)
  const ctx = await ruleCtx()
  const account = must(await supabase.from('bank_accounts').select('id').eq('number', statement.account).maybeSingle()) as { id: number } | null

  const keys = statement.txns.map((t) => t.dedupeKey)
  const existing = new Set<string>()
  for (let i = 0; i < keys.length; i += 100) {
    const chunk = must(await supabase.from('transactions').select('dedupe_key').in('dedupe_key', keys.slice(i, i + 100))) as { dedupe_key: string }[]
    chunk.forEach((r) => existing.add(r.dedupe_key))
  }
  const card4 = new Map(ctx.cards.map((c) => [c.id, c.last4]))
  const manual = (must(await supabase.from('transactions').select('id, amount_rsd, card_id, booked_on, category_id, location_id')
    .eq('source', 'rucno').is('statement_id', null).is('deleted_at', null).neq('class', 'income')
    .gte('booked_on', shift(statement.from, -3)).lte('booked_on', shift(statement.to, 3))) as { id: number; amount_rsd: string; card_id: number | null; booked_on: string; category_id: number | null; location_id: number }[])
  const usedCheques = new Set((must(await supabase.from('transactions').select('cheque_id').not('cheque_id', 'is', null)) as { cheque_id: number }[]).map((r) => r.cheque_id))
  const cheques = (must(await supabase.from('cheques').select('id, number, category_id, location_id').is('deleted_at', null)) as { id: number; number: string; category_id: number | null; location_id: number | null }[])
    .filter((c) => !usedCheques.has(c.id))
  const billRows = must(await supabase.from('bills').select('id, payee_id, category_id, location_id, period, paid_on, amount_due, amount_paid, payment_ref')
    .is('deleted_at', null).gte('period', shift(statement.from, -75)).lte('period', statement.to)) as { id: number; payee_id: number | null; category_id: number; location_id: number; period: string; paid_on: string | null; amount_due: string | null; amount_paid: string | null; payment_ref: string | null }[]
  const linkedBills = new Set(billRows.length ? (must(await supabase.from('transactions').select('bill_id').in('bill_id', billRows.map((b) => b.id)).is('deleted_at', null)) as { bill_id: number }[]).map((r) => r.bill_id) : [])
  const counterparts = (must(await supabase.from('transactions').select('id, dedupe_key, amount_rsd, currency').eq('kind', 'konverzija')
    .gte('booked_on', shift(statement.from, -10)).lte('booked_on', shift(statement.to, 10))) as { id: number; dedupe_key: string; amount_rsd: string; currency: string }[])
    .map((c) => ({ id: c.id, dedupeKey: c.dedupe_key, amount_rsd: toPara(c.amount_rsd), currency: c.currency }))

  const mctx: MatchCtx = {
    cheques, counterparts,
    manual: manual.map((m) => ({ id: m.id, para: toPara(m.amount_rsd), card4: m.card_id ? card4.get(m.card_id) : null, date: m.booked_on })),
    bills: billRows.map((b) => ({ ...b, ref: b.payment_ref, para: toPara(b.amount_paid ?? b.amount_due), linked: linkedBills.has(b.id) })),
  }

  const rows: ReviewRow[] = statement.txns.map((t) => {
    const card_id = t.card4 ? ctx.cards.find((c) => c.last4 === t.card4)?.id ?? null : null
    if (existing.has(t.dedupeKey)) {
      const c = categorize(t, ctx); const l = resolveLocation(t, ctx)
      return { t, status: 'postoji', selected: false, card_id, ...c, ...l, needsReview: false }
    }
    const hint = categorize(t, ctx)
    const m = findMatches(t, { categoryId: hint.category_id, payeeId: hint.payee_id }, mctx)
    let target: Target | undefined
    let candidates: Target[] | undefined
    let manualCategory: number | undefined, manualLocation: number | undefined, billCategory: number | undefined, billLocation: number | undefined
    if (m.kind === 'match') {
      target = m.target
      if (target.type === 'bill') { billCategory = target.category_id; billLocation = target.location_id; mctx.bills = mctx.bills.filter((b) => b.id !== target!.id) }
      if (target.type === 'cheque') { const ch = cheques.find((c) => c.id === target!.id); manualCategory = ch?.category_id ?? undefined; manualLocation = ch?.location_id ?? undefined; mctx.cheques = mctx.cheques.filter((c) => c.id !== target!.id) }
      if (target.type === 'manual') { const mm = manual.find((x) => x.id === target!.id); manualCategory = mm?.category_id ?? undefined; manualLocation = mm?.location_id; mctx.manual = mctx.manual.filter((x) => x.id !== target!.id) }
    } else if (m.kind === 'ambiguous') candidates = m.candidates
    const c = categorize(t, ctx, { manualCategory, billCategory })
    const l = resolveLocation(t, ctx, { manual: manualLocation, billLocation })
    return { t, status: target ? 'spojeno' : candidates ? 'vise' : 'novo', target, candidates, selected: true, card_id, ...c, ...l, needsReview: !!l.needsReview }
  })
  return { statement, sha, accountId: account?.id ?? null, rows, totals, counterparts }
}

export type CommitSummary = { inserted: number; merged: number; skipped: number }

export async function commitImport(r: Review): Promise<CommitSummary> {
  const s = r.statement
  if (!r.totals.ok) throw new Error('Zbir se ne slaže; uvoz nije moguć.')
  let accountId = r.accountId
  if (!accountId) {
    accountId = (must(await supabase.from('bank_accounts').insert({ number: s.account, currency: s.currency, label: `AIK ${s.currency === 'RSD' ? 'dinarski' : 'devizni'}` }).select('id').single()) as { id: number }).id
  }
  let st = must(await supabase.from('statements').select('id').eq('bank_account_id', accountId).eq('number', s.number).eq('period_from', s.from).maybeSingle()) as { id: number } | null
  if (!st) {
    st = must(await supabase.from('statements').insert({
      bank_account_id: accountId, number: s.number, period_from: s.from, period_to: s.to, opening: fromPara(s.opening), closing: fromPara(s.closing),
      outstanding_cheques: s.outstandingCheques,
    }).select('id').single()) as { id: number }
  }
  const summary: CommitSummary = { inserted: 0, merged: 0, skipped: 0 }
  for (const row of r.rows) {
    if (row.status === 'postoji' || !row.selected) { summary.skipped++; continue }
    const t = row.t
    const common = {
      statement_id: st.id, booked_on: t.date, processed_on: t.processed ?? null, dedupe_key: t.dedupeKey, source: 'izvod',
      category_id: row.category_id, category_source: row.category_source, location_id: row.location_id, location_source: row.location_source,
    }
    if (row.target?.type === 'manual') {
      const { error } = await supabase.from('transactions').update({ ...common, counterparty: t.counterparty ?? null, merchant: row.merchant }).eq('id', row.target.id)
      if (error) throw new Error(error.message)
      summary.merged++; continue
    }
    const target = row.target
    const fx = target?.type === 'pair' ? fxCost(t, s.currency, r.counterparts.find((c) => c.id === target.id)) : null
    const { data, error } = await supabase.from('transactions').upsert({
      ...common, amount: fromPara(t.para), currency: s.currency, amount_rsd: fromPara(t.paraRsd), kind: t.kind, card_id: row.card_id,
      counterparty: t.counterparty ?? null, merchant: row.merchant, description: t.description ?? null, class: row.class, payee_id: row.payee_id,
      bill_id: target?.type === 'bill' ? target.id : null, cheque_id: target?.type === 'cheque' ? target.id : null,
      pair_id: target?.type === 'pair' ? target.id : null, fx_cost_rsd: fx && fx.on === 'self' ? fromPara(fx.para) : null,
    }, { onConflict: 'dedupe_key', ignoreDuplicates: true }).select('id')
    if (error) throw new Error(error.message)
    const newId = (data as { id: number }[] | null)?.[0]?.id
    if (target?.type === 'bill') {
      const b = await supabase.from('bills').update({ status: 'placen', paid_on: t.date, amount_paid: fromPara(Math.abs(t.paraRsd)) }).eq('id', target.id)
      if (b.error) throw new Error(b.error.message)
    }
    if (target?.type === 'pair' && newId) {
      const upd: Record<string, unknown> = { pair_id: newId }
      if (fx && fx.on === 'other') upd.fx_cost_rsd = fromPara(fx.para)
      const p = await supabase.from('transactions').update(upd).eq('id', target.id)
      if (p.error) throw new Error(p.error.message)
    }
    if (target) summary.merged++; else summary.inserted++
  }
  const f = await supabase.from('statement_files').insert({ sha256: r.sha, statement_id: st.id })
  if (f.error) throw new Error(f.error.message)
  return summary
}

/** Trošak konverzije = razlika između protivvrednosti evra (srednji kurs sa izvoda) i dinara; beleži se na deviznoj strani. */
function fxCost(t: ParsedTxn, currency: string, other: Counterpart | undefined): { para: number; on: 'self' | 'other' } | null {
  if (!other) return null
  const eurValue = Math.abs(currency === 'EUR' ? t.paraRsd : other.amount_rsd)
  const rsd = currency === 'RSD' ? t.para : other.amount_rsd
  const para = rsd > 0 ? eurValue - rsd : Math.abs(rsd) - eurValue
  return { para, on: currency === 'EUR' ? 'self' : 'other' }
}
