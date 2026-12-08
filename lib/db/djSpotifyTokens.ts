import { createClient } from '@/lib/supabase/serverClient'
import { isTokenExpired } from '@/lib/domain/tokenRefresh'
import { refreshAccessToken } from '@/lib/spotify/oauth'

export async function saveTokens(
  djUserId: string,
  accessToken: string,
  refreshToken: string,
  expiresAt: string,
  scope: string | null,
) {
  const supabase = await createClient()
  const { error } = await supabase.from('dj_spotify_tokens').upsert({
    dj_user_id: djUserId,
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_at: expiresAt,
    scope,
  })
  if (error) throw error
}

export async function getValidAccessToken(djUserId: string): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('dj_spotify_tokens')
    .select('access_token, refresh_token, expires_at')
    .eq('dj_user_id', djUserId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null

  if (!isTokenExpired(data.expires_at)) return data.access_token

  try {
    const refreshed = await refreshAccessToken(data.refresh_token)
    const { error: saveError } = await supabase
      .from('dj_spotify_tokens')
      .update({
        access_token: refreshed.accessToken,
        expires_at: refreshed.expiresAt,
        // Spotify may omit these on refresh: keep what is stored.
        ...(refreshed.refreshToken ? { refresh_token: refreshed.refreshToken } : {}),
        ...(refreshed.scope ? { scope: refreshed.scope } : {}),
      })
      .eq('dj_user_id', djUserId)
    // The error itself is not logged: it can echo row values, which are tokens.
    if (saveError) console.error('Failed to save refreshed Spotify tokens')
    return refreshed.accessToken
  } catch {
    return null
  }
}

// Null when not connected, or connected before scopes were recorded.
export async function getGrantedScopes(djUserId: string): Promise<string[] | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('dj_spotify_tokens')
    .select('scope')
    .eq('dj_user_id', djUserId)
    .maybeSingle()
  if (error) throw error
  return data?.scope?.split(' ').filter(Boolean) ?? null
}

export async function hasSpotifyConnection(djUserId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('dj_spotify_tokens')
    .select('dj_user_id')
    .eq('dj_user_id', djUserId)
    .maybeSingle()
  if (error) throw error
  return data !== null
}
