import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './AuthProvider'
import { Spinner } from '../layout/Spinner'

export function RequireAuth() {
  const { loading, session, role, aal } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!session) return <Navigate to="/prijava" replace state={{ from: location.pathname }} />
  if (role === 'admin' && aal.current !== 'aal2') {
    return <Navigate to={aal.next === 'aal2' ? '/prijava/kod' : '/prijava/dvostepena'} replace />
  }
  return <Outlet />
}

/** Stranica samo za administratora (sa TOTP-om). Baza svakako brani podatke. */
export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth()
  if (!isAdmin) return <p role="alert" className="card p-6 text-slate-700">Nemate pristup ovoj stranici.</p>
  return <>{children}</>
}
