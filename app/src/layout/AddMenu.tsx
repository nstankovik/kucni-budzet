import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ADD_MENU } from './nav'
import { useRole } from '../auth/useRole'

export function AddMenu({ variant }: { variant: 'side' | 'bottom' }) {
  const { isAdmin } = useRole()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const items = ADD_MENU.filter((i) => !i.adminOnly || isAdmin)

  return (
    <div ref={ref} className={variant === 'bottom' ? 'relative flex flex-1 justify-center' : 'relative'}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className={variant === 'bottom'
          ? 'flex flex-col items-center gap-0.5 px-2 py-1 text-xs font-medium text-brand-700'
          : 'btn-primary w-full'}>
        <span aria-hidden className={variant === 'bottom' ? 'flex h-9 w-9 items-center justify-center rounded-full bg-brand-700 text-xl text-white' : ''}>＋</span>
        Dodaj
      </button>
      {open && (
        <div role="menu" className={`absolute z-30 w-64 rounded-xl border border-slate-200 bg-white p-1 shadow-lg ${variant === 'bottom' ? 'bottom-14 left-1/2 -translate-x-1/2' : 'left-0 top-12'}`}>
          {items.map((i) => (
            <Link key={i.to + i.label} to={i.to} role="menuitem" onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-slate-100">
              <span aria-hidden className="w-5 text-center text-slate-500">{i.icon}</span>{i.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
