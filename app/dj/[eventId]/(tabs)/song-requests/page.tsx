import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getEnabledApps } from '@/lib/db/eventApps'
import { loadRankedRequests } from '@/lib/db/rankedRequests'
import { listEventSongs } from '@/lib/db/eventSongs'
import { redirect } from 'next/navigation'
import QueueControl from './QueueControl'

// Reads request-scoped data (cookies via the Supabase server client), so it
// renders as a blocking route rather than needing a Suspense boundary.
export const instant = false

export default async function SongRequestsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { userId, supabase } = await requireDjOwnedEvent(eventId)

  const enabledApps = await getEnabledApps(eventId)
  if (!enabledApps.includes('song_requests')) redirect(`/dj/${eventId}/settings`)

  const [{ requests }, doNotPlay, { data: eventSettings }] = await Promise.all([
    loadRankedRequests(supabase, eventId),
    listEventSongs(supabase, eventId, 'do_not_play'),
    supabase.from('events').select('spotify_queue_public').eq('id', eventId).single(),
  ])

  return (
    <QueueControl
      eventId={eventId}
      djUserId={userId}
      initialRequests={requests}
      initialDoNotPlay={doNotPlay}
      spotifyQueuePublic={Boolean(eventSettings?.spotify_queue_public)}
    />
  )
}
