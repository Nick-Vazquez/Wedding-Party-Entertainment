import { createClient } from '@/lib/supabase/serverClient'
import { exchangeCodeForTokens } from '@/lib/spotify/oauth'
import { saveTokens } from '@/lib/db/djSpotifyTokens'
import { statesMatch } from '@/lib/domain/oauthState'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')

  const cookieStore = await cookies()
  const expectedState = cookieStore.get('spotify_oauth_state')?.value
  // Single use. The path must match the one it was set with, or the browser keeps it.
  cookieStore.delete({ name: 'spotify_oauth_state', path: '/dj/spotify' })

  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/dj/login')

  if (!statesMatch(expectedState, url.searchParams.get('state'))) redirect('/dj?spotify=error&reason=bad_state')
  if (!code) redirect('/dj?spotify=error&reason=missing_params')

  try {
    const tokens = await exchangeCodeForTokens(code)
    await saveTokens(data.user.id, tokens.accessToken, tokens.refreshToken, tokens.expiresAt, tokens.scope)
  } catch {
    redirect('/dj?spotify=error&reason=exchange_failed')
  }
  redirect('/dj?spotify=connected')
}
