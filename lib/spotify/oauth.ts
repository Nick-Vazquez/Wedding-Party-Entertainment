import { getSpotifyEnv } from './env'

const SCOPES = 'user-read-playback-state user-modify-playback-state playlist-modify-private'

export function buildAuthorizeUrl(state: string): string {
  const { clientId, redirectUri } = getSpotifyEnv()
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SCOPES,
    redirect_uri: redirectUri,
    state,
  })
  return `https://accounts.spotify.com/authorize?${params}`
}

export async function exchangeCodeForTokens(code: string, fetchImpl: typeof fetch = fetch) {
  const { clientId, clientSecret, redirectUri } = getSpotifyEnv()
  const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri })
  const response = await fetchImpl('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  })
  if (!response.ok) throw new Error(`Spotify token exchange failed: ${response.status}`)
  const data = await response.json()
  return {
    accessToken: data.access_token as string,
    refreshToken: data.refresh_token as string,
    expiresAt: new Date(Date.now() + data.expires_in * 1000).toISOString(),
    scope: (data.scope ?? null) as string | null,
  }
}

export async function refreshAccessToken(refreshToken: string, fetchImpl: typeof fetch = fetch) {
  const { clientId, clientSecret } = getSpotifyEnv()
  const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken })
  const response = await fetchImpl('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  })
  if (!response.ok) throw new Error(`Spotify token refresh failed: ${response.status}`)
  const data = await response.json()
  return {
    accessToken: data.access_token as string,
    refreshToken: (data.refresh_token ?? null) as string | null,
    expiresAt: new Date(Date.now() + data.expires_in * 1000).toISOString(),
    scope: (data.scope ?? null) as string | null,
  }
}
