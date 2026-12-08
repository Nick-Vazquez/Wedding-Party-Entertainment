'use client'

import { useSyncExternalStore } from 'react'
import { DESKTOP_QUERY, WIDE_QUERY, type Tier } from './tier'

function subscribe(onChange: () => void) {
  const queries = [window.matchMedia(DESKTOP_QUERY), window.matchMedia(WIDE_QUERY)]
  queries.forEach((q) => q.addEventListener('change', onChange))
  return () => queries.forEach((q) => q.removeEventListener('change', onChange))
}

function getSnapshot(): Tier {
  if (window.matchMedia(WIDE_QUERY).matches) return 'wide'
  if (window.matchMedia(DESKTOP_QUERY).matches) return 'desktop'
  return 'phone'
}

// S8: the server and the hydration render both see 'phone'; React re-renders with
// the real tier straight after hydrating.
function getServerSnapshot(): Tier {
  return 'phone'
}

export function useTier(): Tier {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
