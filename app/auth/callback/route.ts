import { createClient } from '@/lib/supabase/serverClient'
import { NextResponse } from 'next/server'

// C4: the magic-link email lands back on the site with a `?code=...` query param
// (the server client defaults to the PKCE flow). Without this handler to exchange
// that code for a session, no DJ session cookie is ever established and /dj
// redirects to /dj/login forever.
export async function GET(request: Request) {
  const { searchParams, protocol } = new URL(request.url)
  // Next's `request.url` origin can't be trusted here — on `next start` it
  // reports the server's default bind host (e.g. "localhost") rather than the
  // Host header the browser actually sent (e.g. "127.0.0.1"), so build the
  // redirect origin from the real Host/X-Forwarded-Host header instead.
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  const origin = `${protocol}//${host}`
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/dj'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  return NextResponse.redirect(`${origin}/dj/login`)
}
