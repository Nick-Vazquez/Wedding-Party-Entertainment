import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getEventPhaseFields } from '@/lib/db/eventPhaseFields'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import RecapCard from './RecapCard'

export const instant = false

export default async function ExportPage({
  params,
}: {
  params: Promise<{ eventId: string }>
}) {
  const { eventId } = await params

  await requireDjOwnedEvent(eventId)
  const fields = await getEventPhaseFields(eventId)

  return (
    <main className="flex max-w-3xl flex-col gap-4">
      <RecapCard eventId={eventId} keepPrivate={fields?.branding.keepRecapPrivate ?? false} />
      <Card>
        <CardHeader>
          <CardTitle>Export</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Export is coming soon.</p>
        </CardContent>
      </Card>
    </main>
  )
}
