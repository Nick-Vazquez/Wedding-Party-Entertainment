'use client'

import { startTransition, useEffect, useOptimistic, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { loadRankedRequests } from '@/lib/db/rankedRequests'
import { listEventSongs } from '@/lib/db/eventSongs'
import { flagDoNotPlay } from '@/lib/domain/doNotPlay'
import { withoutRequest } from '@/lib/domain/requestRanking'
import type { EventSong } from '@/lib/domain/songLists'
import { RequestList } from '@/components/RequestList'
import { RowAlert } from '@/components/RowAlert'
import { useSpotifyQueuePoll } from '@/components/useSpotifyQueuePoll'
import { Button } from '@/components/ui/button'
import type { RankedRequest } from '@/components/RequestRow'
import { acceptSongRequest, rejectSongRequest, type RequestActionResult } from './requestActions'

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

  // A handled row leaves the list at once; on failure it comes back with its alert.
  const [visibleRequests, hideRequest] = useOptimistic(requests, withoutRequest)
  const doNotPlayFlags = flagDoNotPlay(visibleRequests, doNotPlay)

  function handle(request: RankedRequest, action: typeof acceptSongRequest) {
    setRowErrors((prev) => ({ ...prev, [request.id]: '' }))
    startTransition(async () => {
      hideRequest(request.id)
      const result = await action(eventId, request.id).catch((): RequestActionResult => ({ ok: false, error: 'ERROR' }))
      // Updates after an await must be re-wrapped to stay in the transition.
      startTransition(() => {
        if (result.ok) setRequests((prev) => withoutRequest(prev, request.id))
        else setRowErrors((prev) => ({ ...prev, [request.id]: result.error }))
      })
    })
  }

  return (
    <main className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Song requests</h2>
      {needsReconnect && <RowAlert kind="RECONNECT_SPOTIFY" />}
      <RequestList
        requests={visibleRequests}
        emptyMessage="No pending requests."
        showRequesters
        showPreEventTags
        doNotPlayFlags={doNotPlayFlags}
        rowAlerts={rowErrors}
        renderActions={(r) => (
          <>
            <Button onClick={() => handle(r, acceptSongRequest)}>Accept</Button>
            <Button variant="outline" onClick={() => handle(r, rejectSongRequest)}>
              Reject
            </Button>
          </>
        )}
      />
    </main>
  )
}
