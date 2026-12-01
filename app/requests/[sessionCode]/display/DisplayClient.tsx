'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { rankRequests } from '@/lib/domain/requestRanking'

type RankedRequest = {
  id: string
  spotifyTrackId: string
  title: string
  artist: string
  albumArtUrl: string | null
  requestedAt: string
  voteCount: number
  rank: number
}

type Track = { title?: string; artist?: string; albumArtUrl?: string | null } & Record<string, unknown>

export default function DisplayClient({
  eventId,
  initialRequests,
  initialSpotifyQueuePublic,
}: {
  eventId: string
  initialRequests: RankedRequest[]
  initialSpotifyQueuePublic: boolean
}) {
  const [requests, setRequests] = useState<RankedRequest[]>(initialRequests)
  const [spotifyQueuePublic, setSpotifyQueuePublic] = useState(initialSpotifyQueuePublic)
  const [nowPlaying, setNowPlaying] = useState<Track | null>(null)
  const [queue, setQueue] = useState<Track[]>([])

  // Ranked pending-request list: always subscribed/refetched regardless of the
  // Spotify toggle — the Review Focus scenario requires this list to keep working
  // even while the queue mirror is off.
  useEffect(() => {
    const supabase = createClient()

    async function refetch() {
      const { data: pending, error: pendingError } = await supabase
        .from('song_requests')
        .select('id, spotify_track_id, title, artist, album_art_url, requested_at')
        .eq('event_id', eventId)
        .eq('status', 'pending')
      if (pendingError) return

      const { data: voteRows, error: voteError } = await supabase
        .from('request_votes')
        .select('request_id, table_id, song_requests!inner(event_id)')
        .eq('song_requests.event_id', eventId)
      if (voteError) return

      const pendingRequests = pending.map((r) => ({
        id: r.id,
        spotifyTrackId: r.spotify_track_id,
        title: r.title,
        artist: r.artist,
        albumArtUrl: r.album_art_url,
        requestedAt: r.requested_at,
      }))
      const votes = voteRows.map((v: any) => ({ requestId: v.request_id, tableId: v.table_id }))

      const ranked = rankRequests(pendingRequests, votes)
      const rankedRequests = ranked
        .map((r) => {
          const request = pendingRequests.find((req) => req.id === r.requestId)
          if (!request) return null
          return { ...request, voteCount: r.voteCount, rank: r.rank }
        })
        .filter((r): r is RankedRequest => r !== null)
        .sort((a, b) => a.rank - b.rank)

      setRequests(rankedRequests)
    }

    const channel = supabase
      .channel(`requests-display-${eventId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'song_requests', filter: `event_id=eq.${eventId}` }, () => {
        refetch()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'request_votes' }, () => {
        refetch()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [eventId])

  // Live toggle: the DJ can flip spotify_queue_public mid-event, so this must be a
  // Realtime subscription (not a one-time read) for the mirror panel below to
  // appear/disappear without a page reload.
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`event-settings-${eventId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'events', filter: `id=eq.${eventId}` }, (payload) => {
        setSpotifyQueuePublic(Boolean((payload.new as { spotify_queue_public: boolean }).spotify_queue_public))
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [eventId])

  // Spotify queue mirror: only ever subscribed while spotifyQueuePublic is true.
  // Re-runs whenever the toggle flips, so turning it off tears down the
  // subscription and clears the panel; turning it on (re)fetches the current
  // snapshot and subscribes for live updates.
  useEffect(() => {
    if (!spotifyQueuePublic) {
      setNowPlaying(null)
      setQueue([])
      return
    }

    const supabase = createClient()

    async function loadSnapshot() {
      const { data, error } = await supabase
        .from('spotify_queue_snapshot')
        .select('now_playing, queue')
        .eq('event_id', eventId)
        .maybeSingle()
      if (error || !data) return
      setNowPlaying((data.now_playing as Track | null) ?? null)
      setQueue((data.queue as Track[] | null) ?? [])
    }

    loadSnapshot()

    const channel = supabase
      .channel(`queue-snapshot-${eventId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'spotify_queue_snapshot', filter: `event_id=eq.${eventId}` },
        (payload) => {
          const row = payload.new as { now_playing: Track | null; queue: Track[] } | undefined
          if (!row) return
          setNowPlaying(row.now_playing ?? null)
          setQueue(row.queue ?? [])
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [eventId, spotifyQueuePublic])

  return (
    <main>
      {spotifyQueuePublic && (
        <section>
          <h2>Now Playing</h2>
          {nowPlaying ? (
            <p>{nowPlaying.title} — {nowPlaying.artist}</p>
          ) : (
            <p>Nothing playing right now.</p>
          )}
          <h2>Up Next</h2>
          <ol>
            {queue.map((track, index) => (
              <li key={index}>{track.title} — {track.artist}</li>
            ))}
          </ol>
        </section>
      )}

      <h1>Song requests</h1>
      <ol>
        {requests.map((request) => (
          <li key={request.id}>
            #{request.rank} {request.title} — {request.artist} ({request.voteCount} votes)
          </li>
        ))}
      </ol>
    </main>
  )
}
