import { GuestPage } from '@/components/GuestPage'
import Link from 'next/link'
import { DjFooter } from '@/components/DjFooter'
import type { EventConfig } from '@/lib/domain/eventConfig'

export function EventOver({ event }: { event: Pick<EventConfig, 'joinCode' | 'djFooter'> }) {
  return (
    <>
      <GuestPage>
        <p className="text-sm text-muted-foreground">This event is over.</p>
        <Link href={`/event/${event.joinCode}`} className="underline">
          Back to the event page
        </Link>
      </GuestPage>
      <DjFooter footer={event.djFooter} />
    </>
  )
}
