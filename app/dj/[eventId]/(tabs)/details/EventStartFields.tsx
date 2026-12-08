'use client'

import { useSyncExternalStore } from 'react'
import { utcToZoned } from '@/lib/domain/eventTime'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const subscribe = () => () => {}
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export default function EventStartFields({
  startsAt,
  timezone,
}: {
  startsAt: string | null
  timezone: string | null
}) {
  // Empty during SSR: the server's zone is not the DJ's.
  const detected = useSyncExternalStore(subscribe, browserTimeZone, () => '')
  const local = startsAt && timezone ? utcToZoned(startsAt, timezone) : null
  const zone = timezone ?? detected
  // Client-only too: server and browser can ship different zone lists.
  const zones = detected ? new Set(['UTC', ...Intl.supportedValuesOf('timeZone')]) : []

  return (
    <>
      <Label className="flex flex-col items-start gap-1">
        Event date
        <Input type="date" name="eventDate" defaultValue={local?.date ?? ''} />
      </Label>
      <Label className="flex flex-col items-start gap-1">
        Start time
        <Input type="time" name="eventTime" defaultValue={local?.time ?? ''} />
      </Label>
      <Label className="flex flex-col items-start gap-1">
        Timezone
        {/* keyed so the uncontrolled default applies once the browser zone is known */}
        <Input key={zone} name="timezone" list="timezones" defaultValue={zone} />
      </Label>
      <datalist id="timezones">
        {Array.from(zones, (z) => (
          <option key={z} value={z} />
        ))}
      </datalist>
    </>
  )
}
