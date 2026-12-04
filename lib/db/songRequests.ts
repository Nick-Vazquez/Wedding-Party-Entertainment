import { createClient } from '@/lib/supabase/serverClient'
import { addVote } from './requestVotes'
import type { Track } from '@/lib/domain/musicCatalog'

export async function submitOrVoteRequest(
  eventId: string,
  tableId: string,
  track: Track
) {
  const supabase = await createClient()
  const { data: existing, error: lookupError } = await supabase
    .from('song_requests')
    .select('id')
    .eq('event_id', eventId)
    .eq('spotify_track_id', track.providerTrackId)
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
      spotify_track_id: track.providerTrackId,
      title: track.title,
      artist: track.artist,
      album_art_url: track.albumArtUrl,
      isrc: track.isrc,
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
        .eq('spotify_track_id', track.providerTrackId)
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

// Lets the accept/reject routes authorize the caller against the request's owning
// event instead of trusting a djUserId supplied in the request body. Returns false
// for an unknown requestId too, so a stale id is rejected rather than silently
// no-op'ing.
export async function requestBelongsToDj(requestId: string, djUserId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .select('id, events!inner(dj_user_id)')
    .eq('id', requestId)
    .eq('events.dj_user_id', djUserId)
    .maybeSingle()
  if (error) throw error
  return data !== null
}

// Both status transitions return whether they actually changed a row: RLS can
// silently filter the update to zero rows, and reporting success for that hides
// real bugs (e.g. a request the DJ no longer owns, or one already actioned).
export async function acceptRequest(requestId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .update({ status: 'accepted' })
    .eq('id', requestId)
    .select('id')
  if (error) throw error
  return data.length > 0
}

export async function rejectRequest(requestId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .update({ status: 'rejected' })
    .eq('id', requestId)
    .select('id')
  if (error) throw error
  return data.length > 0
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
