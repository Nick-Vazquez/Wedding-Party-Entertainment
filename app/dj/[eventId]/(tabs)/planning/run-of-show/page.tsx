import { Suspense } from 'react'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getPlanning, listRunOfShow } from '@/lib/db/runOfShow'
import { listTemplates } from '@/lib/db/planningTemplates'
import { localStartMinutes } from '@/lib/domain/eventTime'
import { parseTemplates, templatesFor } from '@/lib/domain/planningTemplates'
import { runOfShowTemplateBodySchema, STANDARD_WEDDING } from '@/lib/domain/runOfShowTemplates'
import { RunOfShowSection } from '../RunOfShowSection'

export const instant = false

export default async function RunOfShowPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { supabase, event } = await requireDjOwnedEvent(eventId)
  const [items, planning, savedTemplates] = await Promise.all([
    listRunOfShow(supabase, eventId),
    getPlanning(supabase, eventId),
    listTemplates('run_of_show'),
  ])
  const templates = templatesFor(
    [STANDARD_WEDDING],
    parseTemplates(savedTemplates, 'run_of_show', runOfShowTemplateBodySchema)
  ).map((t) => ({ id: t.id ?? 'standard', name: t.name }))
  const revision = JSON.stringify([items.map((i) => [i.id, i.position, i.updatedAt]), planning])

  return (
    // useSearchParams (open item, S7) needs a boundary under cacheComponents.
    <Suspense>
      {/* Keyed on server state so a router.refresh() remounts with fresh props. */}
      <RunOfShowSection
        key={revision}
        eventId={eventId}
        initialItems={items}
        initialPlanning={planning}
        templates={templates}
        startMinutes={localStartMinutes(event.startsAt, event.timezone)}
      />
    </Suspense>
  )
}
