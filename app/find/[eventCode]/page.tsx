import type { Metadata } from 'next'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { DjFooter } from '@/components/DjFooter'
import { eventLinkMetadata } from '@/app/guestMetadata'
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
    return <main><p>Event not found. Check the link and try again.</p></main>
  }

  return (
    <>
      <FindClient eventId={event.id} eventCode={event.originalJoinCode} />
      <DjFooter footer={event.djFooter} />
    </>
  )
}
