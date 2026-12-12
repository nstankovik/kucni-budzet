import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthProvider'
import { AuthCard } from './AuthCard'
import { TotpCodeForm } from './TotpCodeForm'

export function TotpEnroll() {
  const { session, refresh } = useAuth()
  const navigate = useNavigate()
  const started = useRef(false)
  const [factor, setFactor] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!session || started.current) return
    started.current = true
    ;(async () => {
      const { data: list } = await supabase.auth.mfa.listFactors()
      for (const f of list?.all ?? []) {
        if (f.factor_type === 'totp' && f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
      }
      const { data, error: err } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Telefon ${Date.now()}` })
      if (err || !data) { setError('Uključivanje nije uspelo. Pokušajte ponovo.'); return }
      setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
    })()
  }, [session])

  if (!session) return <Navigate to="/prijava" replace />

  async function verify(code: string) {
    if (!factor) return 'Sačekajte da se pojavi QR kod.'
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
    if (err) return 'Pogrešan kod. Pokušajte ponovo.'
    await refresh()
    navigate('/', { replace: true })
    return null
  }

  return (
    <AuthCard title="Uključite dvostepenu prijavu">
      <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-slate-600">
        <li>Otvorite aplikaciju za autentifikaciju (npr. Google Authenticator).</li>
        <li>Skenirajte QR kod ili ručno unesite ključ.</li>
        <li>Upišite šestocifreni kod koji aplikacija prikaže.</li>
      </ol>
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
      {factor && (
        <div className="mb-5 flex flex-col items-center gap-2">
          <img src={factor.qr} alt="QR kod za aplikaciju za autentifikaciju" className="h-44 w-44 rounded-lg border border-slate-200 bg-white p-2" />
          <code data-testid="totp-secret" className="num break-all rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">{factor.secret}</code>
        </div>
      )}
      <TotpCodeForm onSubmit={verify} />
    </AuthCard>
  )
}
