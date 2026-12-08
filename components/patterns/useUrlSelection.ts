'use client'

import { useCallback } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { withParam } from './withParam'

// S7: editing state lives in the URL without adding history entries. In a
// prerendered route the caller needs a <Suspense> boundary (useSearchParams).
export function useUrlSelection(param: string): [string | null, (id: string | null) => void] {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const selected = searchParams.get(param)

  const setSelected = useCallback(
    (id: string | null) => {
      const query = withParam(searchParams.toString(), param, id)
      // S7: replace, never push.
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    },
    [router, pathname, searchParams, param]
  )

  return [selected, setSelected]
}
