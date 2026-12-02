import { exchangeCodeForTokens } from '@/lib/spotify/oauth'
import { saveTokens } from '@/lib/db/djSpotifyTokens'
import { redirect } from 'next/navigation'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const djUserId = url.searchParams.get('state')
  if (!code || !djUserId) redirect('/dj?spotify=error&reason=missing_params')

  try {
    const tokens = await exchangeCodeForTokens(code)
    await saveTokens(djUserId, tokens.accessToken, tokens.refreshToken, tokens.expiresAt)
  } catch {
    redirect('/dj?spotify=error&reason=exchange_failed')
  }
  redirect('/dj?spotify=connected')
}
