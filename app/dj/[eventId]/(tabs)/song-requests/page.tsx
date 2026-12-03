import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getEnabledApps } from '@/lib/db/eventApps'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'

export const instant = false

export default async function SongRequestsPage({
  params,
}: {
  params: Promise<{ eventId: string }>
}) {
  const { eventId } = await params

  const { event } = await requireDjOwnedEvent(eventId)

  const enabledApps = await getEnabledApps(eventId)
  if (!enabledApps.includes('song_requests')) redirect(`/dj/${eventId}/settings`)

  return (
    <main className="flex flex-col gap-4">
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
    </main>
  )
}
