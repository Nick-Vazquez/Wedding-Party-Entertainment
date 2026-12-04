'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { loadRankedRequests } from '@/lib/db/rankedRequests'
import { parseBranding } from '@/lib/domain/branding'
import { RequestList } from '@/components/RequestList'
import type { RankedRequest } from '@/components/RequestRow'

type Track = { title?: string; artist?: string; albumArtUrl?: string | null } & Record<string, unknown>

export default function DisplayClient({
  eventId,
  initialRequests,
  initialSpotifyQueuePublic,
  initialShowRequesterNames,
}: {
  eventId: string
  initialRequests: RankedRequest[]
  initialSpotifyQueuePublic: boolean
  initialShowRequesterNames: boolean
}) {
  const [requests, setRequests] = useState<RankedRequest[]>(initialRequests)
  const [spotifyQueuePublic, setSpotifyQueuePublic] = useState(initialSpotifyQueuePublic)
  const [showRequesterNames, setShowRequesterNames] = useState(initialShowRequesterNames)
  const [nowPlaying, setNowPlaying] = useState<Track | null>(null)
  const [queue, setQueue] = useState<Track[]>([])

  // Ranked pending-request list: always subscribed/refetched regardless of the
  // Spotify toggle — the Review Focus scenario requires this list to keep working
  // even while the queue mirror is off.
  useEffect(() => {
    const supabase = createClient()

    async function refetch() {
      // On a failed refetch keep what's on screen.
      const next = await loadRankedRequests(supabase, eventId).catch(() => null)
      if (next) setRequests(next.requests)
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
        const row = payload.new as { spotify_queue_public: boolean; branding: unknown }
        setSpotifyQueuePublic(Boolean(row.spotify_queue_public))
        setShowRequesterNames(parseBranding(row.branding).showRequesterNames)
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
    <main className="min-h-screen bg-background p-12">
      {spotifyQueuePublic && (
        <section className="mb-12">
          <h2 className="text-4xl font-bold tracking-tight">Now Playing</h2>
          {nowPlaying ? (
            <p className="mt-3 text-3xl font-medium">
              {nowPlaying.title} — {nowPlaying.artist}
            </p>
          ) : (
            <p className="mt-3 text-3xl font-medium text-muted-foreground">Nothing playing right now.</p>
          )}
          <h2 className="mt-8 text-4xl font-bold tracking-tight">Up Next</h2>
          <ol className="mt-3 space-y-2">
            {queue.map((track, index) => (
              <li key={index} className="text-2xl">
                {track.title} — {track.artist}
              </li>
            ))}
          </ol>
        </section>
      )}

      <h1 className="text-5xl font-bold tracking-tight">Song requests</h1>
      <div className="mt-6">
        <RequestList requests={requests} size="display" showRequesters={showRequesterNames} />
      </div>
    </main>
  )
}
