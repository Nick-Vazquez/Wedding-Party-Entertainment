import type { Metadata } from 'next'
import { Suspense } from 'react'
import Link from 'next/link'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { DjFooter } from '@/components/DjFooter'
import { eventLinkMetadata } from '@/app/guestMetadata'
import { PhaseWatcher } from '@/components/PhaseWatcher'
import { currentPhase } from '@/lib/guestPhase'
import { EventRecap } from '@/components/recap/EventRecap'
import { ThankYouCard } from '@/components/recap/ThankYouCard'
import { YourNightCard } from '@/components/yourNight/YourNightCard'
import PreEventHub from './PreEventHub'
import { Card } from '@/components/ui/card'
import GuestGate from './GuestGate'
import TriviaHint from './TriviaHint'
import { listTablesForEvent } from '@/lib/db/tables'

export async function generateMetadata({ params }: { params: Promise<{ sessionCode: string }> }): Promise<Metadata> {
  return eventLinkMetadata((await params).sessionCode)
}

async function EventHub({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
        <p className="text-sm text-muted-foreground">Session not found. Check the code and try again.</p>
      </main>
    )
  }

  const { phase, changesAt, now } = currentPhase(event)
  const watcher = <PhaseWatcher eventId={event.id} changesAt={changesAt} now={now} />

  if (phase === 'ended') {
    return (
      <>
        {watcher}
        {event.branding.keepRecapPrivate ? <ThankYouCard event={event} /> : <EventRecap event={event} />}
      </>
    )
  }

  if (phase === 'pre-event') {
    return (
      <>
        {watcher}
        <PreEventHub event={event} eventCode={event.joinCode} now={now} />
      </>
    )
  }

  const triviaTables = event.enabledApps.includes('trivia') ? await listTablesForEvent(event.id) : null

  const links = [
    ...(event.enabledApps.includes('trivia')
      ? [{ href: `/play/${event.joinCode}`, label: 'Play trivia' }]
      : []),
    ...(event.enabledApps.includes('song_requests')
      ? [{ href: `/requests/${event.joinCode}`, label: 'Request a song' }]
      : []),
    { href: `/display/${event.joinCode}`, label: 'Live display' },
    { href: `/find/${event.joinCode}`, label: 'Find your table' },
  ]

  return (
    <>
      {watcher}
      <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
        <div className="flex items-center gap-3">
          {event.logoUrl && (
            <img src={event.logoUrl} alt="" width={48} height={48} className="size-12 rounded object-contain" />
          )}
          <div className="flex flex-col">
            <h1 className="text-xl font-semibold">{event.name}</h1>
            <span className="text-sm text-muted-foreground">Code {event.joinCode}</span>
          </div>
        </div>
        <GuestGate eventId={event.id} eventCode={event.originalJoinCode} />
        <YourNightCard eventId={event.id} eventCode={event.originalJoinCode} joinCode={event.joinCode} />
        {triviaTables && <TriviaHint
            eventId={event.id}
            eventCode={event.originalJoinCode}
            playHref={`/play/${event.joinCode}`}
            tables={triviaTables}
          />}
        <div className="flex flex-col gap-2">
          {links.map((link) => (
            <Card key={link.href} className="p-0">
              <Link href={link.href} className="block p-3">
                {link.label}
              </Link>
            </Card>
          ))}
        </div>
        <DjFooter footer={event.djFooter} />
      </main>
    </>
  )
}

export default function EventHubPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
          <p className="text-sm text-muted-foreground">Loading...</p>
        </main>
      }
    >
      <EventHub params={params} />
    </Suspense>
  )
}
