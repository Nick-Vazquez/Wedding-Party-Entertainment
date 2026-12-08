import { GuestPage } from '@/components/GuestPage'
import { DjFooter } from '@/components/DjFooter'
import type { EventConfig } from '@/lib/domain/eventConfig'
import { RecapHeader } from './RecapHeader'

// What the public URL shows when the recap is private: no recap content and no way to it.
export function ThankYouCard({ event }: { event: EventConfig }) {
  return (
    <GuestPage>
      <RecapHeader event={event}>
        {event.subtitle && <p className="text-muted-foreground">{event.subtitle}</p>}
      </RecapHeader>
      <p className="text-center">Thanks for celebrating with us</p>
      <DjFooter footer={event.djFooter} />
    </GuestPage>
  )
}
