import { loadRankedRequests } from '@/lib/db/rankedRequests'
import { getEventById } from '@/lib/db/events'
import { createClient } from '@/lib/supabase/serverClient'
import { listEventSongs } from '@/lib/db/eventSongs'
import { redirect } from 'next/navigation'
import QueueControl from './QueueControl'

// This route reads uncached, request-scoped data (createClient() calls
// cookies() via the Supabase server client) on every request, so it cannot be
// prerendered under cacheComponents. `instant = false` opts it into Next's
// "blocking route" rendering mode instead of requiring a Suspense boundary.
export const instant = false

export default async function RequestsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) redirect('/dj')

  const { requests: rankedRequests } = await loadRankedRequests(await createClient(), eventId)

  const doNotPlay = await listEventSongs(supabase, eventId, 'do_not_play')

  const { data: eventSettings } = await supabase
    .from('events')
    .select('spotify_queue_public')
    .eq('id', eventId)
    .single()

  return (
    <QueueControl
      eventId={eventId}
      djUserId={userData.user.id}
      initialRequests={rankedRequests}
      initialDoNotPlay={doNotPlay}
      spotifyQueuePublic={Boolean(eventSettings?.spotify_queue_public)}
    />
  )
}
