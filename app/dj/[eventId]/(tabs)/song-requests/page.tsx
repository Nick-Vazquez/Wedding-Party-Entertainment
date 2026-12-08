import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getEnabledApps } from '@/lib/db/eventApps'
import { getEventPhaseFields } from '@/lib/db/eventPhaseFields'
import { requesterNamesMode } from '@/lib/domain/requester'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import RequesterNamesCard from './RequesterNamesCard'

export const instant = false

export default async function SongRequestsPage({
  params,
}: {
  params: Promise<{ eventId: string }>
}) {
  const { eventId } = await params

  const { event } = await requireDjOwnedEvent(eventId)

  const [enabledApps, fields] = await Promise.all([getEnabledApps(eventId), getEventPhaseFields(eventId)])
  if (!enabledApps.includes('song_requests')) redirect(`/dj/${eventId}/details`)

  return (
    <main className="flex max-w-3xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Song Requests</CardTitle>
        </CardHeader>
        <CardContent>
          <Link
            href={`/dj/${event.id}/requests`}
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Manage song requests
          </Link>
        </CardContent>
      </Card>
      {fields && <RequesterNamesCard eventId={eventId} mode={requesterNamesMode(fields.branding)} />}
    </main>
  )
}
