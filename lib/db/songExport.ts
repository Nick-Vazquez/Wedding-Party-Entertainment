import type { SupabaseClient } from '@supabase/supabase-js'
import { listEventSongs } from '@/lib/db/eventSongs'
import { listRunOfShow } from '@/lib/db/runOfShow'
import type { buildSongExport } from '@/lib/domain/songExport'
import { songRefFromRequest } from '@/lib/domain/songRef'

// song_requests has no length limits, unlike SongRef. Truncate rather than drop.
const MAX_TEXT = 200

export async function loadSongExportInput(
  supabase: SupabaseClient,
  eventId: string
): Promise<Parameters<typeof buildSongExport>[0]> {
  const [items, songs, { data, error }] = await Promise.all([
    listRunOfShow(supabase, eventId),
    listEventSongs(supabase, eventId),
    // Votes are embedded: a flat vote query would hit PostgREST's 1000-row cap.
    supabase
      .from('song_requests')
      .select('spotify_track_id, isrc, title, artist, album_art_url, requested_at, request_votes(voter_id)')
      .eq('event_id', eventId)
      .eq('pre_event', true)
      .in('status', ['accepted', 'played']),
  ])
  if (error) throw error

  const requests = data.map((r) => ({
    song: songRefFromRequest({
      spotifyTrackId: r.spotify_track_id,
      isrc: r.isrc,
      title: r.title.slice(0, MAX_TEXT),
      artist: r.artist.slice(0, MAX_TEXT),
      albumArtUrl: r.album_art_url,
    }),
    votes: r.request_votes.length,
    requestedAt: r.requested_at,
  }))
  return { items, songs, requests }
}
