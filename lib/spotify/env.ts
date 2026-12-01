export function getSpotifyEnv(): { clientId: string; clientSecret: string; redirectUri: string } {
  const clientId = process.env.SPOTIFY_CLIENT_ID
  if (!clientId) throw new Error('Missing SPOTIFY_CLIENT_ID')

  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET
  if (!clientSecret) throw new Error('Missing SPOTIFY_CLIENT_SECRET')

  const redirectUri = process.env.SPOTIFY_REDIRECT_URI
  if (!redirectUri) throw new Error('Missing SPOTIFY_REDIRECT_URI')

  return { clientId, clientSecret, redirectUri }
}
