import { createClient } from '@/lib/supabase/serverClient'
import { addVote } from './requestVotes'

export async function submitOrVoteRequest(
  eventId: string,
  tableId: string,
  track: { id: string; title: string; artist: string; albumArtUrl: string | null }
) {
  const supabase = await createClient()
  const { data: existing, error: lookupError } = await supabase
    .from('song_requests')
    .select('id')
    .eq('event_id', eventId)
    .eq('spotify_track_id', track.id)
    .eq('status', 'pending')
    .maybeSingle()
  if (lookupError) throw lookupError

  if (existing) {
    await addVote(existing.id, tableId)
    return
  }

  const { data: created, error: insertError } = await supabase
    .from('song_requests')
    .insert({
      event_id: eventId,
      spotify_track_id: track.id,
      title: track.title,
      artist: track.artist,
      album_art_url: track.albumArtUrl,
    })
    .select('id')
    .single()

  if (insertError) {
    // Race: another guest's insert for the same (event_id, spotify_track_id) won
    // the partial unique index between our lookup and our insert. Fall back to the
    // dedupe-as-vote path instead of surfacing a failed request to this guest.
    if (insertError.code === '23505') {
      const { data: winner, error: refetchError } = await supabase
        .from('song_requests')
        .select('id')
        .eq('event_id', eventId)
        .eq('spotify_track_id', track.id)
        .eq('status', 'pending')
        .single()
      if (refetchError) throw refetchError
      await addVote(winner.id, tableId)
      return
    }
    throw insertError
  }

  await addVote(created.id, tableId)
}

export async function listPendingRequestsForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .select('id, spotify_track_id, title, artist, album_art_url, requested_at')
    .eq('event_id', eventId)
    .eq('status', 'pending')
  if (error) throw error
  return data.map((r) => ({
    id: r.id,
    spotifyTrackId: r.spotify_track_id,
    title: r.title,
    artist: r.artist,
    albumArtUrl: r.album_art_url,
    requestedAt: r.requested_at,
  }))
}

export async function acceptRequest(requestId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('song_requests').update({ status: 'accepted' }).eq('id', requestId)
  if (error) throw error
}

export async function rejectRequest(requestId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('song_requests').update({ status: 'rejected' }).eq('id', requestId)
  if (error) throw error
}

export async function markPlayedIfNowPlaying(eventId: string, spotifyTrackId: string) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('song_requests')
    .update({ status: 'played' })
    .eq('event_id', eventId)
    .eq('spotify_track_id', spotifyTrackId)
    .eq('status', 'accepted')
  if (error) throw error
}
