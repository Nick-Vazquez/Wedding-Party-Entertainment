import type { SupabaseClient } from '@supabase/supabase-js'
import { toRankedRequests, type RankedRequest, type Vote } from '@/lib/domain/requestRanking'

// Takes the client so server pages and browser Realtime refetches share one query.
// Votes are embedded: a flat vote query would hit PostgREST's 1000-row cap.
export async function loadRankedRequests(
  supabase: SupabaseClient,
  eventId: string,
  statuses: ('pending' | 'accepted')[] = ['pending']
): Promise<{ requests: RankedRequest[]; votes: Vote[] }> {
  const { data, error } = await supabase
    .from('song_requests')
    .select('id, spotify_track_id, isrc, title, artist, album_art_url, requested_at, requester_name, pre_event, request_votes(voter_id)')
    .eq('event_id', eventId)
    .in('status', statuses)
  if (error) throw error

  const votes = data.flatMap((r) =>
    r.request_votes.map((v: { voter_id: string }) => ({ requestId: r.id, voterId: v.voter_id }))
  )
  const pending = data.map((r) => ({
    id: r.id,
    spotifyTrackId: r.spotify_track_id,
    isrc: r.isrc,
    title: r.title,
    artist: r.artist,
    albumArtUrl: r.album_art_url,
    requestedAt: r.requested_at,
    requesterName: r.requester_name,
    preEvent: r.pre_event,
  }))
  return { requests: toRankedRequests(pending, votes), votes }
}
