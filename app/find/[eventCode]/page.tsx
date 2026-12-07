import { GuestPage } from '@/components/GuestPage'
import type { Metadata } from 'next'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { DjFooter } from '@/components/DjFooter'
import { eventLinkMetadata } from '@/app/guestMetadata'
import { PhaseWatcher } from '@/components/PhaseWatcher'
import { currentPhase } from '@/lib/guestPhase'
import { EventOver } from '@/components/EventOver'
import FindClient from './FindClient'

// This route reads uncached, request-scoped data (getEventByJoinCode() calls
// cookies() via the Supabase server client) on every request, so it cannot be
// prerendered under cacheComponents. `instant = false` opts it into Next's
// "blocking route" rendering mode instead of requiring a Suspense boundary.
export const instant = false

export async function generateMetadata({ params }: { params: Promise<{ eventCode: string }> }): Promise<Metadata> {
  return eventLinkMetadata((await params).eventCode)
}

export default async function FindPage({ params }: { params: Promise<{ eventCode: string }> }) {
  const { eventCode } = await params
  const event = await getEventByJoinCode(eventCode)

  if (!event) {
    return <GuestPage><p>Event not found. Check the link and try again.</p></GuestPage>
  }

  const { phase, changesAt, now } = currentPhase(event)
  if (phase === 'ended') {
    return (
      <>
        <PhaseWatcher eventId={event.id} changesAt={changesAt} now={now} />
        <EventOver event={event} />
      </>
    )
  }

  const published = phase !== 'pre-event' || event.branding.seatingPublished

  return (
    <>
      <PhaseWatcher eventId={event.id} changesAt={changesAt} now={now} />
      {published ? (
        <FindClient eventId={event.id} eventCode={event.originalJoinCode} />
      ) : (
        <GuestPage>
          <p className="text-sm text-muted-foreground">Seating isn&apos;t published yet.</p>
        </GuestPage>
      )}
      <DjFooter footer={event.djFooter} />
    </>
  )
}
