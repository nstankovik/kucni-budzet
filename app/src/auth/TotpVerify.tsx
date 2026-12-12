import { Navigate, useNavigate } from 'react-router'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthProvider'
import { AuthCard } from './AuthCard'
import { TotpCodeForm } from './TotpCodeForm'

export function TotpVerify() {
  const { session, refresh } = useAuth()
  const navigate = useNavigate()
  if (!session) return <Navigate to="/prijava" replace />

  async function verify(code: string) {
    const { data } = await supabase.auth.mfa.listFactors()
    const factor = data?.totp[0]
    if (!factor) return 'Dvostepena prijava nije uključena.'
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
    if (error) return 'Pogrešan kod. Pokušajte ponovo.'
    await refresh()
    navigate('/', { replace: true })
    return null
  }

  return (
    <AuthCard title="Kod iz aplikacije">
      <p className="mb-4 text-sm text-slate-600">Upišite šestocifreni kod iz aplikacije za autentifikaciju na telefonu.</p>
      <TotpCodeForm onSubmit={verify} />
      <button type="button" className="btn-ghost mt-3 w-full" onClick={() => supabase.auth.signOut()}>Odjavi se</button>
    </AuthCard>
  )
}
