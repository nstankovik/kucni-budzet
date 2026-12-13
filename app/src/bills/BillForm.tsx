import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { supabase } from '../lib/supabase'
import { must, useAsync } from '../lib/useAsync'
import { useRefData } from '../lib/refData'
import { formatRSD, fromPara, parseAmount, toPara } from '../lib/money'
import { isoDate } from '../lib/dates'
import { PageHeader } from '../layout/PageHeader'
import { ErrorText, SelectField, TextField } from '../layout/Field'
import { billStatus } from './status'
import { getBill } from './api'
import { Spinner } from '../layout/Spinner'
import { useAuth } from '../auth/AuthProvider'
import { accountDigits, formatAccount, monthFromText, parseIpsQr } from './ipsQr'
import { decodeQrFromFile } from './scanQr'
import { CameraScanner } from './CameraScanner'
import { linkBillsToStatement, type SavedBill } from './linkToStatement'

type Payee = { id: number; name: string; account_number: string | null; default_category_id: number | null; default_location_id: number | null }
type NewPayee = { name: string; account: string; model: string | null }
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const SAVED = 'id, category_id, payee_id, location_id, period, paid_on, amount_paid, amount_due, currency, payment_ref'
const EXCLUDED_KINDS = ['prihod', 'interni']

export function BillForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const ref = useRefData()
  const payees = useAsync(async () => must(await supabase.from('payees').select('id, name, account_number, default_category_id, default_location_id')
    .is('deleted_at', null).order('name')) as Payee[], [])
  const [f, setF] = useState({ payee_id: '', category_id: '', location_id: '', month: isoDate(new Date()).slice(0, 7),
    amount_due: '', amount_paid: '', due_on: '', paid_on: '', note: '', payment_ref: '' })
  const { isAdmin } = useAuth()
  const [newPayee, setNewPayee] = useState<NewPayee | null>(null)
  const [scanInfo, setScanInfo] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(!id)

  useEffect(() => {
    if (!id) return
    getBill(Number(id)).then((b) => { setLoaded(true); setF({
      payee_id: b.payee_id?.toString() ?? '', category_id: String(b.category_id), location_id: String(b.location_id),
      month: b.period.slice(0, 7), amount_due: b.amount_due ? formatRSD(toPara(b.amount_due)) : '',
      amount_paid: b.amount_paid ? formatRSD(toPara(b.amount_paid)) : '', due_on: b.due_on ?? '', paid_on: b.paid_on ?? '', note: b.note ?? '', payment_ref: b.payment_ref ?? '',
    }) }).catch((e) => setError(e.message))
  }, [id])

  const [camera, setCamera] = useState(false)
  function fromCamera(text: string) {
    setCamera(false); setError(null); setScanInfo(null)
    if (!applyQr(text)) setError('Pročitan je QR kod, ali to nije nalog za plaćanje (NBS IPS).')
  }

  async function scan(file: File | undefined) {
    if (!file) return
    setScanning(true); setError(null); setScanInfo(null)
    try {
      const text = await decodeQrFromFile(file)
      if (!text) { setError('Na slici nije pronađen QR kod. Probajte „Skeniraj kamerom”, ili slikajte bliže i oštrije (QR preko pola kadra).'); return }
      if (!applyQr(text)) setError('Pročitan je QR kod, ali to nije nalog za plaćanje (NBS IPS).')
    } catch (err) { setError(`QR kod nije pročitan: ${(err as Error).message}`) } finally { setScanning(false) }
  }

  function applyQr(text: string): boolean {
      const q = parseIpsQr(text)
      if (!q) return false
      const known = payees.data?.find((p) => p.account_number && accountDigits(p.account_number) === q.account)
      if (known) { pickPayee(String(known.id)); setNewPayee(null) } else { setF((s) => ({ ...s, payee_id: '' })); setNewPayee({ name: q.name, account: q.account, model: q.model }) }
      setF((s) => ({ ...s,
        amount_due: q.para != null ? formatRSD(q.para) : s.amount_due,
        note: q.purpose ?? s.note, payment_ref: q.reference ?? '',
        month: monthFromText(q.purpose) ?? s.month }))
      setScanInfo(`Učitano sa QR koda: ${known?.name ?? `${q.name} (novi primalac)`}${q.para != null ? `, ${formatRSD(q.para)} RSD` : ''}. Proverite i sačuvajte.`)
      return true
  }

  function pickPayee(value: string) {
    const p = payees.data?.find((x) => x.id === Number(value))
    setF((s) => ({ ...s, payee_id: value,
      category_id: p?.default_category_id ? String(p.default_category_id) : s.category_id,
      location_id: p?.default_location_id ? String(p.default_location_id) : s.location_id }))
  }

  async function save(e: FormEvent) {
    e.preventDefault(); setError(null)
    let due: number | null = null, paid: number | null = null
    try {
      due = f.amount_due ? parseAmount(f.amount_due).para : null
      paid = f.amount_paid ? parseAmount(f.amount_paid).para : null
    } catch (err) { setError((err as Error).message); return }
    if (!f.category_id || !f.location_id) { setError('Izaberite kategoriju i lokaciju.'); return }
    let payeeId = f.payee_id ? Number(f.payee_id) : null
    if (!payeeId && newPayee) {
      const p = await supabase.from('payees').insert({ name: newPayee.name, account_number: formatAccount(newPayee.account), model: newPayee.model,
        match_pattern: escapeRe(newPayee.name).replace(/\s+/g, '\\s*'), default_category_id: Number(f.category_id), default_location_id: Number(f.location_id) }).select('id').single()
      if (p.error) { setError(p.error.message); return }
      payeeId = p.data.id
    }
    const row = {
      payee_id: payeeId, payment_ref: f.payment_ref || null, category_id: Number(f.category_id), location_id: Number(f.location_id),
      period: `${f.month}-01`, amount_due: due === null ? null : fromPara(due), amount_paid: paid === null ? null : fromPara(paid),
      due_on: f.due_on || null, paid_on: f.paid_on || (paid ? isoDate(new Date()) : null), note: f.note || null,
      status: billStatus(due, paid),
    }
    const res = id ? await supabase.from('bills').update(row).eq('id', Number(id)).select(SAVED).single() : await supabase.from('bills').insert({ ...row, source: 'rucno' }).select(SAVED).single()
    if (res.error) { setError(res.error.message); return }
    // Ako je izvod za taj mesec već uvezen, račun se odmah vezuje za uplatu (ne broji se dvaput).
    if (isAdmin) { try { await linkBillsToStatement([res.data as SavedBill]) } catch { /* ostaje na listi za usklađivanje */ } }
    navigate(`/racuni?mesec=${f.month}`)
  }

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  if (!loaded) return <Spinner />
  return (
    <>
      <PageHeader title={id ? 'Izmena računa' : 'Nov račun'} />
      <div className="card mb-3 flex flex-wrap items-center gap-3 p-4">
        <button type="button" className="btn-primary" onClick={() => { setError(null); setCamera(true) }}>Skeniraj kamerom</button>
        <label className="btn-ghost cursor-pointer">
          {scanning ? 'Čitam…' : 'Izaberi sliku'}
          <input type="file" accept="image/*" className="sr-only" aria-label="Fotografija QR koda"
            onChange={(e) => { void scan(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <p className="text-sm text-slate-500">„Skeniraj kamerom” čita QR kod uživo. „Izaberi sliku” učitava fotografiju ili sken računa.</p>
        {camera && <CameraScanner onResult={fromCamera} onClose={() => setCamera(false)} />}
        {scanInfo && <p role="status" className="w-full text-sm text-emerald-800">{scanInfo}</p>}
      </div>
      <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-2">
        <SelectField label="Primalac" value={f.payee_id} onChange={(e) => pickPayee(e.target.value)}>
          <option value="">{newPayee ? `Novi: ${newPayee.name}` : '—'}</option>
          {payees.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </SelectField>
        <SelectField label="Kategorija" value={f.category_id} onChange={set('category_id')} required>
          <option value="">—</option>
          {ref.data?.categories.filter((c) => !EXCLUDED_KINDS.includes(c.kind)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
        <SelectField label="Lokacija" value={f.location_id} onChange={set('location_id')} required>
          <option value="">—</option>
          {ref.data?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </SelectField>
        <TextField label="Mesec" type="month" required value={f.month} onChange={set('month')} />
        <TextField label="Zaduženje" inputMode="decimal" placeholder="npr. 4.549,00" value={f.amount_due} onChange={set('amount_due')} />
        <TextField label="Plaćeno" inputMode="decimal" value={f.amount_paid} onChange={set('amount_paid')} />
        <TextField label="Rok" type="date" value={f.due_on} onChange={set('due_on')} />
        <TextField label="Datum plaćanja" type="date" value={f.paid_on} onChange={set('paid_on')} />
        <TextField label="Poziv na broj" value={f.payment_ref} onChange={set('payment_ref')} />
        <TextField label="Napomena" value={f.note} onChange={set('note')} />
        {newPayee && !f.payee_id && <p className="text-sm text-slate-600 sm:col-span-2">Pri čuvanju se dodaje novi primalac <strong>{newPayee.name}</strong>, račun {formatAccount(newPayee.account)}.</p>}
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className="btn-primary">Sačuvaj</button>
          <button type="button" className="btn-ghost" onClick={() => navigate(-1)}>Otkaži</button>
        </div>
        <ErrorText error={error} />
      </form>
    </>
  )
}
