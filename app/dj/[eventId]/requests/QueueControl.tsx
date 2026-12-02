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

export default function QueueControl({
  eventId,
  djUserId,
  initialRequests,
  spotifyQueuePublic,
}: {
  eventId: string
  djUserId: string
  initialRequests: RankedRequest[]
  spotifyQueuePublic: boolean
}) {
  const [requests, setRequests] = useState<RankedRequest[]>(initialRequests)
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  // Seeded from SSR, then kept live: a DJ flipping the toggle on mid-event without
  // reloading this page must start the poller, or the display's mirror stays dead.
  const [queuePublic, setQueuePublic] = useState(spotifyQueuePublic)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`event-settings-dj-${eventId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'events', filter: `id=eq.${eventId}` }, (payload) => {
        setQueuePublic(Boolean((payload.new as { spotify_queue_public: boolean }).spotify_queue_public))
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [eventId])

  useEffect(() => {
    if (!queuePublic) return

    const interval = setInterval(async () => {
      try {
        const response = await fetch(`/api/dj/${eventId}/queue-snapshot`, {
          method: 'POST',
          body: JSON.stringify({ djUserId }),
        })
        if (!response.ok) {
          const body = await response.json().catch(() => ({}))
          if (body.error === 'RECONNECT_SPOTIFY') {
            setRowErrors((prev) => ({ ...prev, _poll: 'RECONNECT_SPOTIFY' }))
          } else {
            console.error('Queue snapshot poll failed', response.status)
          }
        } else {
          setRowErrors((prev) => {
            if (!prev._poll) return prev
            const { _poll, ...rest } = prev
            return rest
          })
        }
      } catch (err) {
        console.error('Queue snapshot poll failed', err)
      }
    }, 3000)

    return () => {
      clearInterval(interval)
    }
  }, [eventId, djUserId, queuePublic])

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
      .channel(`requests-${eventId}`)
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

  async function accept(request: RankedRequest) {
    setRowErrors((prev) => ({ ...prev, [request.id]: '' }))
    const response = await fetch(`/api/requests/${request.id}/accept`, {
      method: 'POST',
      body: JSON.stringify({ spotifyTrackId: request.spotifyTrackId }),
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({}))
      if (body.error === 'NO_ACTIVE_DEVICE') {
        setRowErrors((prev) => ({ ...prev, [request.id]: 'NO_ACTIVE_DEVICE' }))
      } else if (body.error === 'RECONNECT_SPOTIFY') {
        setRowErrors((prev) => ({ ...prev, [request.id]: 'RECONNECT_SPOTIFY' }))
      } else {
        setRowErrors((prev) => ({ ...prev, [request.id]: 'ERROR' }))
      }
    }
  }

  async function reject(request: RankedRequest) {
    setRowErrors((prev) => ({ ...prev, [request.id]: '' }))
    const response = await fetch(`/api/requests/${request.id}/reject`, { method: 'POST' })
    if (!response.ok) {
      setRowErrors((prev) => ({ ...prev, [request.id]: 'ERROR' }))
    }
  }

  return (
    <main>
      <h1>Song requests</h1>
      {rowErrors._poll === 'RECONNECT_SPOTIFY' && (
        <p role="alert">
          <a href="/dj/spotify/connect">Reconnect Spotify</a>
        </p>
      )}
      <ol>
        {requests.map((request) => (
          <li key={request.id}>
            #{request.rank} {request.title} — {request.artist} ({request.voteCount} votes)
            <button onClick={() => accept(request)}>Accept</button>
            <button onClick={() => reject(request)}>Reject</button>
            {rowErrors[request.id] === 'NO_ACTIVE_DEVICE' && <p role="alert">Start playback on a device first</p>}
            {rowErrors[request.id] === 'RECONNECT_SPOTIFY' && (
              <p role="alert">
                <a href="/dj/spotify/connect">Reconnect Spotify</a>
              </p>
            )}
            {rowErrors[request.id] === 'ERROR' && <p role="alert">Could not update this request. Try again.</p>}
          </li>
        ))}
      </ol>
    </main>
  )
}
