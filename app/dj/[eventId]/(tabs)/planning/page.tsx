import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { listEventSongs } from '@/lib/db/eventSongs'
import { getPlanning, listRunOfShow } from '@/lib/db/runOfShow'
import { listTemplates } from '@/lib/db/planningTemplates'
import { localStartMinutes } from '@/lib/domain/eventTime'
import { parseTemplates, templatesFor } from '@/lib/domain/planningTemplates'
import { runOfShowTemplateBodySchema, STANDARD_WEDDING } from '@/lib/domain/runOfShowTemplates'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { RunOfShowSection } from './RunOfShowSection'
import { SongsSection } from './SongsSection'

export const instant = false

export default async function PlanningPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { supabase, event } = await requireDjOwnedEvent(eventId)
  const [songs, items, planning, savedTemplates] = await Promise.all([
    listEventSongs(supabase, eventId),
    listRunOfShow(supabase, eventId),
    getPlanning(supabase, eventId),
    listTemplates('run_of_show'),
  ])
  const templates = templatesFor(
    [STANDARD_WEDDING],
    parseTemplates(savedTemplates, 'run_of_show', runOfShowTemplateBodySchema)
  ).map((t) => ({ id: t.id ?? 'standard', name: t.name }))
  const runOfShowRevision = JSON.stringify([items.map((i) => [i.id, i.position, i.updatedAt]), planning])

  const songsRevision = songs.map((s) => `${s.id}:${s.list}:${s.position}:${s.note ?? ''}`).join('|')

  return (
    <main className="flex flex-col gap-4">
      {/* Keyed on server state so a router.refresh() remounts with fresh props. */}
      <RunOfShowSection
        key={runOfShowRevision}
        eventId={eventId}
        initialItems={items}
        initialPlanning={planning}
        templates={templates}
        startMinutes={localStartMinutes(event.startsAt, event.timezone)}
      />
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
