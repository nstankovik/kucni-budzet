export type NavItem = { to: string; label: string; adminOnly?: boolean; icon: string }

export const MAIN_NAV: NavItem[] = [
  { to: '/', label: 'Početna', icon: '◧' },
  { to: '/transakcije', label: 'Transakcije', icon: '⇄' },
  { to: '/racuni', label: 'Računi', icon: '▤' },
]

export const MORE_NAV: NavItem[] = [
  { to: '/cekovi', label: 'Čekovi', icon: '✎' },
  { to: '/uvoz', label: 'Uvoz izvoda', adminOnly: true, icon: '⇪' },
  { to: '/obrisano', label: 'Obrisano', icon: '⌫' },
  { to: '/podesavanja', label: 'Podešavanja', adminOnly: true, icon: '⚙' },
]

export const ADD_MENU: NavItem[] = [
  { to: '/racuni/novi', label: 'Račun', icon: '▤' },
  { to: '/cekovi/novi', label: 'Ček', adminOnly: true, icon: '✎' },
  { to: '/gotovina/nova', label: 'Raspodela gotovine', icon: '¤' },
  { to: '/transakcije/nova', label: 'Kartični trošak unapred', adminOnly: true, icon: '▭' },
  { to: '/prihod/novi', label: 'Prihod', adminOnly: true, icon: '+' },
  { to: '/uvoz', label: 'Uvoz izvoda', adminOnly: true, icon: '⇪' },
]
