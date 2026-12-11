'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'

type WaitlistContextValue = {
  email: string
  setEmail: (email: string) => void
  focusNameNonce: number
  requestNameFocus: () => void
}

const WaitlistContext = createContext<WaitlistContextValue | null>(null)

// Shares the email between the hero form and the full form, and lets the hero ask
// the full form to focus its name field.
export function WaitlistProvider({ children }: { children: React.ReactNode }) {
  const [email, setEmail] = useState('')
  const [focusNameNonce, setNonce] = useState(0)
  const requestNameFocus = useCallback(() => setNonce((n) => n + 1), [])
  const value = useMemo(
    () => ({ email, setEmail, focusNameNonce, requestNameFocus }),
    [email, focusNameNonce, requestNameFocus],
  )
  return <WaitlistContext.Provider value={value}>{children}</WaitlistContext.Provider>
}

export function useWaitlist() {
  const ctx = useContext(WaitlistContext)
  if (!ctx) throw new Error('useWaitlist must be used inside <WaitlistProvider>')
  return ctx
}
