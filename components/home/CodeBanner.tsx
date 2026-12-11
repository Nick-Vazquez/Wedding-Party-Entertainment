'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

// A stray ?code= on the root means a Supabase auth redirect landed here instead
// of /auth/callback (misconfigured redirect allow-list): the PKCE code was never
// exchanged, so the visitor is NOT signed in. Read client-side so `/` stays static.
export function CodeBanner() {
  const code = useSearchParams().get('code')
  if (!code) return null
  return (
    <p role="alert" className="border-b border-border bg-destructive/10 px-5 py-3 text-center text-sm text-destructive">
      Sign-in didn&apos;t go through. Please <Link href="/dj/login" className="underline">try the magic link again</Link>.
    </p>
  )
}
