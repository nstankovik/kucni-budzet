import { useState, type FormEvent } from 'react'

export function TotpCodeForm({ onSubmit }: { onSubmit: (code: string) => Promise<string | null> }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    const err = await onSubmit(code.trim())
    if (err) { setError(err); setCode('') }
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="totp" className="label">Šestocifreni kod</label>
        <input id="totp" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required
          className="field num text-center text-2xl tracking-[0.4em]" value={code} onChange={(e) => setCode(e.target.value)} />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="submit" className="btn-primary w-full" disabled={busy}>Potvrdi</button>
    </form>
  )
}
