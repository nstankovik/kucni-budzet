import { useCallback, useEffect, useState } from 'react'

/** Učitava podatke i daje reload; greška Supabase-a se prikazuje korisniku. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const run = useCallback(fn, deps)
  const reload = useCallback(async () => {
    setLoading(true)
    try { setData(await run()); setError(null) } catch (e) { setError((e as Error).message) } finally { setLoading(false) }
  }, [run])
  useEffect(() => { void reload() }, [reload])
  return { data, error, loading, reload, setData }
}

/** Baca grešku iz Supabase odgovora, inače vraća podatke. */
export function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}
