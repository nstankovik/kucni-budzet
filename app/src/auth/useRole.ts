import { useAuth } from './AuthProvider'

/** Uloga za prikaz u interfejsu; pravi pristup uvek sprovodi baza. */
export function useRole() {
  const { role, isAdmin } = useAuth()
  return { role, isAdmin }
}
