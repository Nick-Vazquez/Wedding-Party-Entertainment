import Link from 'next/link'
import { DjFooter } from '@/components/DjFooter'
import type { EventConfig } from '@/lib/domain/eventConfig'

export function EventOver({ event }: { event: Pick<EventConfig, 'joinCode' | 'djFooter'> }) {
  return (
    <>
      <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
        <p className="text-sm text-muted-foreground">This event is over.</p>
        <Link href={`/event/${event.joinCode}`} className="underline">
          Back to the event page
        </Link>
      </main>
      <DjFooter footer={event.djFooter} />
    </>
  )
}
