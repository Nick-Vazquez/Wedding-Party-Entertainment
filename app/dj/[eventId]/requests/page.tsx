import { getEventById } from '@/lib/db/events'
import { listPendingRequestsForEvent } from '@/lib/db/songRequests'
import { listVotesForEvent } from '@/lib/db/requestVotes'
import { rankRequests } from '@/lib/domain/requestRanking'
import { createClient } from '@/lib/supabase/serverClient'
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

  const requests = await listPendingRequestsForEvent(eventId)
  const votes = await listVotesForEvent(eventId)
  const ranked = rankRequests(requests, votes)

  const rankedRequests = ranked
    .map((r) => {
      const request = requests.find((req) => req.id === r.requestId)
      if (!request) return null
      return { ...request, voteCount: r.voteCount, rank: r.rank }
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => a.rank - b.rank)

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
      spotifyQueuePublic={Boolean(eventSettings?.spotify_queue_public)}
    />
  )
}
