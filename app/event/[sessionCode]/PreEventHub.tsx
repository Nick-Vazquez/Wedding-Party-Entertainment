import { GuestPage } from '@/components/GuestPage'
import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { DjFooter } from '@/components/DjFooter'
import { formatEventStart } from '@/lib/domain/eventTime'
import type { EventConfig } from '@/lib/domain/eventConfig'
import Countdown from './Countdown'

export default function PreEventHub({ event, eventCode, now }: { event: EventConfig; eventCode: string; now: number }) {
  const { startsAt, timezone } = event
  const links = [
    ...(event.branding.seatingPublished ? [{ href: `/find/${eventCode}`, label: 'Find your table' }] : []),
    ...(event.enabledApps.includes('song_requests')
      ? [{ href: `/requests/${eventCode}`, label: 'What gets you on the dance floor?' }]
      : []),
  ]

  return (
    <GuestPage className="items-center text-center">
      {event.logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={event.logoUrl} alt="" className="size-24 rounded object-contain" />
      )}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{event.name}</h1>
        {event.subtitle && <p className="text-muted-foreground">{event.subtitle}</p>}
      </div>
      {startsAt && timezone && (
        <>
          <p className="text-sm text-muted-foreground">{formatEventStart(startsAt, timezone)}</p>
          <Countdown msLeft={Date.parse(startsAt) - now} />
        </>
      )}
      <div className="flex w-full flex-col gap-2">
        {links.map((link) => (
          <Card key={link.href} className="p-0">
            <Link href={link.href} className="block p-3">
              {link.label}
            </Link>
          </Card>
        ))}
      </div>
      <DjFooter footer={event.djFooter} />
    </GuestPage>
  )
}
