import { NavLink, Outlet } from 'react-router'
import { MAIN_NAV, MORE_NAV } from './nav'
import { AddMenu } from './AddMenu'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'

const sideLink = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-brand-50 font-semibold text-brand-800' : 'text-slate-700 hover:bg-slate-100'}`
const bottomLink = ({ isActive }: { isActive: boolean }) =>
  `flex flex-1 flex-col items-center gap-0.5 px-2 py-1 text-xs ${isActive ? 'font-semibold text-brand-700' : 'text-slate-600'}`

export function AppShell() {
  const { isAdmin, session } = useAuth()
  const more = MORE_NAV.filter((i) => !i.adminOnly || isAdmin)

  return (
    <div className="min-h-dvh lg:flex">
      <nav aria-label="Glavni meni" className="hidden w-64 shrink-0 flex-col gap-1 border-r border-slate-200 bg-white p-4 lg:flex lg:min-h-dvh">
        <div className="mb-4 flex items-center gap-2 px-2">
          <img src="/icon.svg" alt="" className="h-8 w-8" />
          <span className="font-semibold">Kućni budžet</span>
        </div>
        <div className="mb-3"><AddMenu variant="side" /></div>
        {[...MAIN_NAV, ...more].map((i) => (
          <NavLink key={i.to} to={i.to} end={i.to === '/'} className={sideLink}>
            <span aria-hidden className="w-5 text-center text-slate-500">{i.icon}</span>{i.label}
          </NavLink>
        ))}
        <div className="mt-auto border-t border-slate-100 pt-3 text-xs text-slate-500">
          <p className="truncate px-2">{session?.user.email}</p>
          <button type="button" className="btn-ghost mt-1 w-full justify-start" onClick={() => supabase.auth.signOut()}>Odjavi se</button>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 lg:px-8 lg:pb-10">
        <Outlet />
      </main>

      <nav aria-label="Donja navigacija" className="fixed inset-x-0 bottom-0 z-20 flex items-end border-t border-slate-200 bg-white/95 px-1 pb-[max(env(safe-area-inset-bottom),0.4rem)] pt-1 backdrop-blur lg:hidden">
        {MAIN_NAV.map((i) => (
          <NavLink key={i.to} to={i.to} end={i.to === '/'} className={bottomLink}>
            <span aria-hidden className="text-lg leading-none">{i.icon}</span>{i.label}
          </NavLink>
        ))}
        <AddMenu variant="bottom" />
        <NavLink to="/vise" className={bottomLink}><span aria-hidden className="text-lg leading-none">⋯</span>Više</NavLink>
      </nav>
    </div>
  )
}
