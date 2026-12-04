'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { loadRankedRequests } from '@/lib/db/rankedRequests'
import { RequestList } from '@/components/RequestList'
import { RowAlert } from '@/components/RowAlert'
import { Button } from '@/components/ui/button'
import type { RankedRequest } from '@/components/RequestRow'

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
      {rowErrors._poll === 'RECONNECT_SPOTIFY' && <RowAlert kind="RECONNECT_SPOTIFY" />}
      <RequestList
        requests={requests}
        showRequesters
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
