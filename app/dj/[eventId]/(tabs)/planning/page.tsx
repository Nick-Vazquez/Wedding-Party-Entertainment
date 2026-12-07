import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { listEventSongs } from '@/lib/db/eventSongs'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { SongsSection } from './SongsSection'

export const instant = false

export default async function PlanningPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { supabase } = await requireDjOwnedEvent(eventId)
  const songs = await listEventSongs(supabase, eventId)

  const songsRevision = songs.map((s) => `${s.id}:${s.list}:${s.position}:${s.note ?? ''}`).join('|')

  return (
    <main className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Run of show</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">Coming soon.</CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Questionnaire</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">Coming soon.</CardContent>
      </Card>
      {/* Keyed on server state so a router.refresh() remounts with fresh props. */}
      <SongsSection key={songsRevision} eventId={eventId} initialSongs={songs} />
    </main>
  )
}
