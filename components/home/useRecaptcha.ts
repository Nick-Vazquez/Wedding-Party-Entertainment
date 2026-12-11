'use client'

import { useCallback, useRef } from 'react'

type Grecaptcha = {
  ready(cb: () => void): void
  execute(siteKey: string, opts: { action: string }): Promise<string>
  render(
    container: HTMLElement,
    params: { sitekey: string; callback: (t: string) => void; 'expired-callback': () => void },
  ): number
  reset(widgetId?: number): void
}

declare global {
  interface Window {
    grecaptcha?: Grecaptcha
  }
}

const V3_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_V3_SITE_KEY
const V2_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_V2_SITE_KEY
const LOAD_TIMEOUT_MS = 8000

// Module-level so the script is injected once per page, however many forms arm it.
let loader: Promise<Grecaptcha> | null = null

function loadScript(): Promise<Grecaptcha> {
  if (loader) return loader
  loader = new Promise<Grecaptcha>((resolve, reject) => {
    const s = document.createElement('script')
    // With only a v2 key, `render=explicit` loads the API without a v3 binding.
    s.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(V3_KEY ?? 'explicit')}`
    s.async = true
    s.onload = () => {
      const g = window.grecaptcha
      if (g) g.ready(() => resolve(g))
      else reject(new Error('grecaptcha missing after load'))
    }
    s.onerror = () => {
      loader = null // allow a retry on the next arm()
      reject(new Error('recaptcha script failed to load'))
    }
    document.head.appendChild(s)
  })
  return loader
}

const withTimeout = <T,>(p: Promise<T>) =>
  Promise.race([
    p,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('recaptcha timeout')), LOAD_TIMEOUT_MS)),
  ])

export function useRecaptcha() {
  const widgetId = useRef<number | null>(null)

  const arm = useCallback(() => {
    if (!V3_KEY && !V2_KEY) return
    loadScript().catch(() => {})
  }, [])

  // Resolves null with no key (dev bypass; the server decides) or on any failure.
  const getV3Token = useCallback(async (): Promise<string | null> => {
    if (!V3_KEY) return null
    try {
      const g = await withTimeout(loadScript())
      return await withTimeout(g.execute(V3_KEY, { action: 'waitlist' }))
    } catch {
      return null
    }
  }, [])

  // onError fires when the widget can't be shown (no key, blocked/failed script).
  const renderV2 = useCallback(
    (container: HTMLElement, onToken: (t: string | null) => void, onError?: () => void) => {
      if (!V2_KEY) {
        onError?.()
        return
      }
      withTimeout(loadScript())
        .then((g) => {
          widgetId.current = g.render(container, {
            sitekey: V2_KEY,
            callback: (t) => onToken(t),
            'expired-callback': () => onToken(null),
          })
        })
        .catch(() => onError?.())
    },
    [],
  )

  const resetV2 = useCallback(() => {
    if (widgetId.current !== null) window.grecaptcha?.reset(widgetId.current)
  }, [])

  return { arm, getV3Token, renderV2, resetV2, v3Enabled: Boolean(V3_KEY) }
}
