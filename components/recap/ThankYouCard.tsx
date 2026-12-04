import { DjFooter } from '@/components/DjFooter'
import type { EventConfig } from '@/lib/domain/eventConfig'
import { RecapHeader } from './RecapHeader'

// What the public URL shows when the recap is private: no recap content and no way to it.
export function ThankYouCard({ event }: { event: EventConfig }) {
  return (
    <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
      <RecapHeader event={event}>
        {event.subtitle && <p className="text-muted-foreground">{event.subtitle}</p>}
      </RecapHeader>
      <p className="text-center">Thanks for celebrating with us</p>
      <DjFooter footer={event.djFooter} />
    </main>
  )
}
