import { loadRankedRequests } from '@/lib/db/rankedRequests'
import { createClient } from '@/lib/supabase/serverClient'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { DjFooter } from '@/components/DjFooter'
import { noindexMetadata } from '@/app/guestMetadata'
import { PhaseWatcher } from '@/components/PhaseWatcher'
import { showsRequesterNames } from '@/lib/domain/requester'
import { currentPhase } from '@/lib/guestPhase'
import DisplayClient from './DisplayClient'

// This route reads uncached, request-scoped data (getEventByJoinCode() calls
// cookies() via the Supabase server client) on every request, so it cannot be
// prerendered under cacheComponents. `instant = false` opts it into Next's
// "blocking route" rendering mode instead of requiring a Suspense boundary.
export const instant = false
export const metadata = noindexMetadata

export default async function RequestsDisplayPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return <main><p>Session not found.</p></main>
  }

  const { requests: rankedRequests } = await loadRankedRequests(await createClient(), event.id)

  const { phase, changesAt, now } = currentPhase(event)

  return (
    <>
      <PhaseWatcher eventId={event.id} changesAt={changesAt} now={now} />
      <DisplayClient
        eventId={event.id}
        initialRequests={rankedRequests}
        initialSpotifyQueuePublic={event.spotifyQueuePublic}
        showRequesterNames={showsRequesterNames(event.branding, phase)}
      />
      <DjFooter footer={event.djFooter} variant="display" />
    </>
  )
}
