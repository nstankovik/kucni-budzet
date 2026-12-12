import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

/** Menja jedan parametar adrese polazeći od TRENUTNE adrese, pa brze uzastopne izmene ne gaze jedna drugu. */
export function useParamSetter() {
  const [params, setParams] = useSearchParams()
  const setParam = useCallback((k: string, v: string) => {
    const p = new URLSearchParams(window.location.search)
    if (v) p.set(k, v); else p.delete(k)
    setParams(p, { replace: true })
  }, [setParams])
  return [params, setParam] as const
}
