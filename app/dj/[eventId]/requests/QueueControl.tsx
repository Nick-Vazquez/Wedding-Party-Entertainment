'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { loadRankedRequests } from '@/lib/db/rankedRequests'
import { listEventSongs } from '@/lib/db/eventSongs'
import { flagDoNotPlay } from '@/lib/domain/doNotPlay'
import type { EventSong } from '@/lib/domain/songLists'
import { RequestList } from '@/components/RequestList'
import { RowAlert } from '@/components/RowAlert'
import { useSpotifyQueuePoll } from '@/components/useSpotifyQueuePoll'
import { Button } from '@/components/ui/button'
import type { RankedRequest } from '@/components/RequestRow'

export default function QueueControl({
  eventId,
  djUserId,
  initialRequests,
  initialDoNotPlay,
  spotifyQueuePublic,
}: {
  eventId: string
  djUserId: string
  initialRequests: RankedRequest[]
  initialDoNotPlay: EventSong[]
  spotifyQueuePublic: boolean
}) {
  const [requests, setRequests] = useState<RankedRequest[]>(initialRequests)
  const [doNotPlay, setDoNotPlay] = useState<EventSong[]>(initialDoNotPlay)
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  // Seeded from SSR, then kept live: a DJ flipping the toggle on mid-event without
  // reloading this page must start the poller, or the display's mirror stays dead.
  const [queuePublic, setQueuePublic] = useState(spotifyQueuePublic)
  const needsReconnect = useSpotifyQueuePoll(eventId, djUserId, queuePublic)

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
    const supabase = createClient()

    async function refetch() {
      // On a failed refetch keep what's on screen.
      const next = await loadRankedRequests(supabase, eventId).catch(() => null)
      if (next) setRequests(next.requests)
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

  // The planning page edits this list in another tab; refresh when the DJ returns.
  useEffect(() => {
    const supabase = createClient()
    async function reload() {
      const next = await listEventSongs(supabase, eventId, 'do_not_play').catch(() => null)
      if (next) setDoNotPlay(next)
    }
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [eventId])

  const doNotPlayFlags = flagDoNotPlay(requests, doNotPlay)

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
    <main className="flex flex-col gap-4 p-4">
      <h1 className="text-lg font-semibold">Song requests</h1>
      {needsReconnect && <RowAlert kind="RECONNECT_SPOTIFY" />}
      <RequestList
        requests={requests}
        showRequesters
        showPreEventTags
        doNotPlayFlags={doNotPlayFlags}
        rowAlerts={rowErrors}
        renderActions={(r) => (
          <>
            <Button onClick={() => accept(r)}>Accept</Button>
            <Button variant="outline" onClick={() => reject(r)}>
              Reject
            </Button>
          </>
        )}
      />
    </main>
  )
}
