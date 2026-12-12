import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export type Role = 'admin' | 'member'
type Aal = { current: string | null; next: string | null }
type AuthState = {
  loading: boolean
  session: Session | null
  role: Role | null
  aal: Aal
  /** Admin sa dvostepenom prijavom: jedini koji ima administratorska prava u bazi (odluka 16). */
  isAdmin: boolean
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [aal, setAal] = useState<Aal>({ current: null, next: null })
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (s: Session | null) => {
    setSession(s)
    if (!s) { setRole(null); setAal({ current: null, next: null }); setLoading(false); return }
    const [{ data: profile }, { data: level }] = await Promise.all([
      supabase.from('profiles').select('role').eq('id', s.user.id).maybeSingle(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ])
    setRole((profile?.role as Role | undefined) ?? 'member')
    setAal({ current: level?.currentLevel ?? null, next: level?.nextLevel ?? null })
    setLoading(false)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => load(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      // Odloženo da se ne poziva Supabase iz samog povratnog poziva (preporuka supabase-js).
      setTimeout(() => load(s), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    await load(data.session)
  }, [load])

  const value: AuthState = { loading, session, role, aal, isAdmin: role === 'admin' && aal.current === 'aal2', refresh }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth mora biti unutar AuthProvider')
  return ctx
}
