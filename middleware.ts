import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { getSupabaseEnv } from '@/lib/supabase/env'

// C4: standard @supabase/ssr middleware pattern. Refreshes the Supabase auth
// session cookie on every request so a DJ's session survives across requests
// instead of expiring — without this, the server client in serverClient.ts has no
// mechanism to refresh an expiring access token on its own.
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request })

  const { url, anonKey } = getSupabaseEnv()
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  // Must be called to refresh the session — do not remove.
  await supabase.auth.getUser()

  return response
}

export const config = {
  matcher: ['/((?!api/og/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
