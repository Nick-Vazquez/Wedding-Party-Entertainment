import { GuestPage } from '@/components/GuestPage'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { eventLinkMetadata, noindexMetadata } from '@/app/guestMetadata'
import { DjFooter } from '@/components/DjFooter'
import { PhaseWatcher } from '@/components/PhaseWatcher'
import { EventRecap } from '@/components/recap/EventRecap'
import { RecapHeader } from '@/components/recap/RecapHeader'
import { getEventById } from '@/lib/db/events'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { checkRecapPass, findRecapEvent } from '@/lib/db/recapAccess'
import { currentPhase } from '@/lib/guestPhase'
import PasswordForm from './PasswordForm'
import { RECAP_PASS_COOKIE } from './passCookie'

export const instant = false

async function findEvent(slug: string) {
  const eventId = await findRecapEvent(slug)
  const row = eventId ? await getEventById(eventId) : null
  return row ? getEventByJoinCode(row.joinCode) : null
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const event = await findEvent((await params).slug)
  // Logo and names only, whatever the phase.
  return event ? eventLinkMetadata(event.joinCode, { namesOnly: true }) : noindexMetadata
}

export default async function PrivateRecapPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ wrong?: string }>
}) {
  const { slug } = await params
  const event = await findEvent(slug)
  if (!event) return <GuestPage><p>Page not found. Check the link and try again.</p></GuestPage>
  if (!event.branding.keepRecapPrivate) redirect(`/event/${event.joinCode}`)

  const { phase, changesAt, now } = currentPhase(event)
  const watcher = <PhaseWatcher eventId={event.id} changesAt={changesAt} now={now} />
  const pass = (await cookies()).get(RECAP_PASS_COOKIE)?.value

  if (phase === 'ended' && pass && (await checkRecapPass(slug, pass))) {
    return (
      <>
        {watcher}
        <EventRecap event={event} recapSlug={slug} />
      </>
    )
  }

  return (
    <>
      {watcher}
      <GuestPage>
        <RecapHeader event={event} />
        {phase === 'ended' ? (
          <PasswordForm slug={slug} wrong={(await searchParams).wrong !== undefined} />
        ) : (
          <p className="text-center text-muted-foreground">The recap will be here after the event.</p>
        )}
        <DjFooter footer={event.djFooter} />
      </GuestPage>
    </>
  )
}
