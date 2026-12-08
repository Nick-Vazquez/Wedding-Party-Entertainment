'use client'

import { useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import { withParam } from './withParam'

// S7: editing state lives in the URL without adding history entries. In a
// prerendered route the caller needs a <Suspense> boundary (useSearchParams).
export function useUrlSelection(param: string): [string | null, (id: string | null) => void] {
  const searchParams = useSearchParams()
  const selected = searchParams.get(param)

  const setSelected = useCallback(
    (id: string | null) => {
      // D-14: native replaceState is synced into the router (useSearchParams updates)
      // without re-rendering server components. Read the live URL so two setters
      // called in one tick don't overwrite each other. S7: replace, never push.
      const query = withParam(window.location.search, param, id)
      window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`)
    },
    [param]
  )

  return [selected, setSelected]
}
