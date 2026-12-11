import { createClient } from '@/lib/supabase/serverClient'
import { buildAuthorizeUrl } from '@/lib/spotify/oauth'
import { generateOAuthState } from '@/lib/domain/oauthState'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export async function GET() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/dj/login')

  const state = generateOAuthState()
  const cookieStore = await cookies()
  cookieStore.set('spotify_oauth_state', state, {
    httpOnly: true,
    // Not strict: the callback arrives as a cross-site navigation from Spotify.
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/dj/spotify',
    maxAge: 600,
  })
  redirect(buildAuthorizeUrl(state))
}
