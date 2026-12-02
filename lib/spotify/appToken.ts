import { getSpotifyEnv } from './env'

let cached: { token: string; expiresAt: number } | null = null

export async function getAppToken(deps?: { fetchImpl?: typeof fetch; now?: () => number }): Promise<string> {
  const fetchImpl = deps?.fetchImpl ?? fetch
  const now = deps?.now ?? (() => Date.now())

  const currentTime = now()
  if (cached && currentTime < cached.expiresAt) {
    return cached.token
  }

  const { clientId, clientSecret } = getSpotifyEnv()
  const auth = btoa(`${clientId}:${clientSecret}`)

  const response = await fetchImpl('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  })

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '<unreadable body>')
    console.error(`Spotify auth failed: ${response.status} ${response.statusText}`, {
      headers: Object.fromEntries(response.headers.entries()),
      body: bodyText,
    })
    throw new Error(`Spotify auth failed: ${response.status} ${response.statusText} - ${bodyText}`)
  }

  const body = (await response.json()) as { access_token: string; expires_in: number }
  cached = {
    token: body.access_token,
    expiresAt: now() + body.expires_in * 1000,
  }

  return body.access_token
}

// For testing only
export function __clearCache() {
  cached = null
}
