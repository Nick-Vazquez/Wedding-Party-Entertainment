import { createClient } from '@/lib/supabase/serverClient'
import { addVote } from './requestVotes'
import type { Track } from '@/lib/domain/musicCatalog'
import { claimsRequest, type Requester } from '@/lib/domain/requester'

async function findPendingRequest(eventId: string, providerTrackId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .select('id, requester_name')
    .eq('event_id', eventId)
    .eq('spotify_track_id', providerTrackId)
    .eq('status', 'pending')
    .maybeSingle()
  if (error) throw error
  return data as { id: string; requester_name: string | null } | null
}

// A request for an already pending track is a vote, and may claim it.
async function joinPendingRequest(
  existing: { id: string; requester_name: string | null },
  voterId: string,
  requester: Requester | null
) {
  if (claimsRequest(existing.requester_name, requester)) {
    const supabase = await createClient()
    // The function re-checks "still anonymous", so racing claims can't overwrite.
    const { error } = await supabase.rpc('claim_song_request', {
      p_request_id: existing.id,
      p_guest_id: requester!.guestId,
      p_name: requester!.name,
      p_voter_id: voterId,
    })
    if (error) throw error
  }
  await addVote(existing.id, voterId)
}

export async function submitOrVoteRequest(
  eventId: string,
  voterId: string,
  track: Track,
  requester: Requester | null,
  preEvent: boolean
) {
  const existing = await findPendingRequest(eventId, track.providerTrackId)
  if (existing) {
    await joinPendingRequest(existing, voterId, requester)
    return
  }

  const supabase = await createClient()
  const { data: created, error: insertError } = await supabase
    .from('song_requests')
    .insert({
      event_id: eventId,
      spotify_track_id: track.providerTrackId,
      title: track.title,
      artist: track.artist,
      album_art_url: track.albumArtUrl,
      isrc: track.isrc,
      requester_guest_id: requester?.guestId ?? null,
      requester_name: requester?.name ?? null,
      requester_voter_id: voterId,
      pre_event: preEvent,
    })
    .select('id')
    .single()

  if (insertError) {
    // Race: another guest's insert for the same (event_id, spotify_track_id) won
    // the partial unique index between our lookup and our insert. Fall back to the
    // dedupe-as-vote path instead of surfacing a failed request to this guest.
    if (insertError.code === '23505') {
      const winner = await findPendingRequest(eventId, track.providerTrackId)
      if (winner) {
        await joinPendingRequest(winner, voterId, requester)
        return
      }
    }
    throw insertError
  }

  await addVote(created.id, voterId)
}

// The event of a pending request; null if there is no such request.
export async function getPendingRequestEventId(requestId: string): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .select('event_id')
    .eq('id', requestId)
    .eq('status', 'pending')
    .maybeSingle()
  if (error) throw error
  return data?.event_id ?? null
}

// Lets the accept/reject actions authorize the caller against the request's owning
// event and read the track id server-side instead of trusting client input. Null
// for an unknown, foreign or already actioned request, so a stale id is rejected
// rather than re-queued on Spotify.
export async function findDjPendingRequest(
  requestId: string,
  eventId: string,
  djUserId: string
): Promise<{ spotifyTrackId: string } | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .select('spotify_track_id, events!inner(dj_user_id)')
    .eq('id', requestId)
    .eq('event_id', eventId)
    .eq('status', 'pending')
    .eq('events.dj_user_id', djUserId)
    .maybeSingle()
  if (error) throw error
  return data ? { spotifyTrackId: data.spotify_track_id as string } : null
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

// The DJ picked this request as now playing. Null if it isn't theirs to play any more.
export async function markRequestPlayed(requestId: string, eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .update({ status: 'played' })
    .eq('id', requestId)
    .eq('event_id', eventId)
    .in('status', ['pending', 'accepted'])
    .select('spotify_track_id, title, artist, album_art_url, isrc, requester_name')
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const track: Track = {
    provider: 'spotify',
    providerTrackId: data.spotify_track_id,
    title: data.title,
    artist: data.artist,
    albumArtUrl: data.album_art_url,
    isrc: data.isrc,
  }
  return { track, requesterName: data.requester_name as string | null }
}

export async function listRequesterNames(eventId: string, providerTrackIds: string[]) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .select('spotify_track_id, requester_name')
    .eq('event_id', eventId)
    .in('spotify_track_id', providerTrackIds)
    .in('status', ['accepted', 'played'])
    .not('requester_name', 'is', null)
    .order('requested_at')
  if (error) throw error
  return new Map(data.map((r) => [r.spotify_track_id as string, r.requester_name as string]))
}
