import { createClient } from '@/lib/supabase/serverClient'
import { NextResponse } from 'next/server'

// C4: the magic-link email lands back on the site with a `?code=...` query param
// (the server client defaults to the PKCE flow). Without this handler to exchange
// that code for a session, no DJ session cookie is ever established and /dj
// redirects to /dj/login forever.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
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
