import { createClient } from '@/lib/supabase/serverClient'
import { isTokenExpired } from '@/lib/domain/tokenRefresh'
import { refreshAccessToken } from '@/lib/spotify/oauth'

export async function saveTokens(djUserId: string, accessToken: string, refreshToken: string, expiresAt: string) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('dj_spotify_tokens')
    .upsert({ dj_user_id: djUserId, access_token: accessToken, refresh_token: refreshToken, expires_at: expiresAt })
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
    await supabase
      .from('dj_spotify_tokens')
      .update({ access_token: refreshed.accessToken, expires_at: refreshed.expiresAt })
      .eq('dj_user_id', djUserId)
    return refreshed.accessToken
  } catch {
    return null
  }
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
