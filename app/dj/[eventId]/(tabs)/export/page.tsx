import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'

export const instant = false

export default async function ExportPage({
  params,
}: {
  params: Promise<{ eventId: string }>
}) {
  const { eventId } = await params

  await requireDjOwnedEvent(eventId)

  return (
    <main className="flex flex-col gap-4">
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
