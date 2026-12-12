import { NavLink, Outlet } from 'react-router'
import { RequireAdmin } from '../auth/RequireAuth'
import { PageHeader } from '../layout/PageHeader'

const TABS = [
  ['primaoci', 'Primaoci'], ['kartice', 'Kartice'], ['kategorije', 'Kategorije'], ['pravila', 'Pravila'], ['clanovi', 'Članovi'],
] as const

export function SettingsPage() {
  return (
    <RequireAdmin>
      <PageHeader title="Podešavanja" />
      <nav aria-label="Podešavanja" className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map(([to, label]) => (
          <NavLink key={to} to={to} className={({ isActive }) =>
            `whitespace-nowrap border-b-2 px-3 py-2 text-sm ${isActive ? 'border-brand-700 font-semibold text-brand-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
            {label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </RequireAdmin>
  )
}
