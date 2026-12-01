import { exchangeCodeForTokens } from '@/lib/spotify/oauth'
import { saveTokens } from '@/lib/db/djSpotifyTokens'
import { redirect } from 'next/navigation'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const djUserId = url.searchParams.get('state')
  if (!code || !djUserId) redirect('/dj?spotify=error')

  const tokens = await exchangeCodeForTokens(code)
  await saveTokens(djUserId, tokens.accessToken, tokens.refreshToken, tokens.expiresAt)
  redirect('/dj?spotify=connected')
}
