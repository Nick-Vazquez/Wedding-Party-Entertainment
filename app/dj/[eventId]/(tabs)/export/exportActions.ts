'use server'

import { isUuid } from '@/lib/auth/djEventApi'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getGrantedScopes, getValidAccessToken } from '@/lib/db/djSpotifyTokens'
import { loadSongExportInput } from '@/lib/db/songExport'
import { hasPlaylistScope, type PlaylistResult } from '@/lib/domain/playlistExporter'
import { buildSongExport, playlistSongs } from '@/lib/domain/songExport'
import { spotifyPlaylistExporter } from '@/lib/spotify/playlist'

// Server actions are public endpoints: re-check ownership on every call.
export async function exportToSpotify(eventId: string): Promise<PlaylistResult> {
  if (!isUuid(eventId)) throw new Error('Not found')
  const { supabase, event, userId } = await requireDjOwnedEvent(eventId)
  if (!hasPlaylistScope(await getGrantedScopes(userId))) return { status: 'reconnect' }

  const rows = buildSongExport(await loadSongExportInput(supabase, eventId))
  const exporter = spotifyPlaylistExporter(async () => {
    const token = await getValidAccessToken(userId)
    if (!token) throw new Error('No Spotify access token')
    return token
  })
  return exporter.createPlaylist(`${event.name} — Run of show`, playlistSongs(rows))
}
