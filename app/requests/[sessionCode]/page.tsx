import { loadRankedRequests } from '@/lib/db/rankedRequests'
import { createClient } from '@/lib/supabase/serverClient'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { DjFooter } from '@/components/DjFooter'
import { noindexMetadata } from '@/app/guestMetadata'
import { PhaseWatcher } from '@/components/PhaseWatcher'
import { showsRequesterNames } from '@/lib/domain/requester'
import { currentPhase } from '@/lib/guestPhase'
import RequestsPlayClient from './RequestsPlayClient'

// This route reads uncached, request-scoped data (getEventByJoinCode() calls
// cookies() via the Supabase server client) on every request, so it cannot be
// prerendered under cacheComponents. `instant = false` opts it into Next's
// "blocking route" rendering mode instead of requiring a Suspense boundary.
export const instant = false
export const metadata = noindexMetadata

export default async function RequestsPlayPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return <main><p>Session not found. Check the code and try again.</p></main>
  }

  // Same shape the display page loads: guests need to see and upvote the live
  // ranked list on their own phones, not just on the big screen.
  const { requests: rankedRequests, votes } = await loadRankedRequests(await createClient(), event.id)

  const { phase, changesAt, now } = currentPhase(event)

  return (
    <>
      <PhaseWatcher eventId={event.id} changesAt={changesAt} now={now} />
      <RequestsPlayClient
        eventId={event.id}
        eventCode={event.originalJoinCode}
        showRequesterNames={showsRequesterNames(event.branding, phase)}
        initialRequests={rankedRequests}
        initialVotes={votes}
      />
      <DjFooter footer={event.djFooter} />
    </>
  )
}
