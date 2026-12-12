import { Link } from 'react-router'
import { MORE_NAV } from '../layout/nav'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { PageHeader } from '../layout/PageHeader'

export function MorePage() {
  const { isAdmin, session } = useAuth()
  return (
    <>
      <PageHeader title="Više" />
      <div className="card divide-y divide-slate-100">
        {MORE_NAV.filter((i) => !i.adminOnly || isAdmin).map((i) => (
          <Link key={i.to} to={i.to} className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50">
            <span aria-hidden className="w-5 text-center text-slate-500">{i.icon}</span>{i.label}
          </Link>
        ))}
        <button type="button" className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-red-700 hover:bg-red-50" onClick={() => supabase.auth.signOut()}>
          <span aria-hidden className="w-5 text-center">⏻</span>Odjavi se <span className="ml-auto text-xs text-slate-500">{session?.user.email}</span>
        </button>
      </div>
    </>
  )
}
