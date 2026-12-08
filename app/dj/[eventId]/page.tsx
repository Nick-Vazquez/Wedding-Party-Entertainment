import { redirect } from 'next/navigation'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getEventPhaseFields } from '@/lib/db/eventPhaseFields'
import { currentPhase } from '@/lib/guestPhase'
import type { EventPhase } from '@/lib/domain/eventPhase'

export const instant = false

// S6 + D-28: entering an event lands on the section for its phase. Only this bare
// entry URL redirects; a deep link to a section always opens that section.
const LANDING: Record<EventPhase, string> = { 'pre-event': 'planning/run-of-show', live: 'live', ended: 'export' }

export default async function EventIndexRedirect({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  await requireDjOwnedEvent(eventId)
  const fields = await getEventPhaseFields(eventId)
  const phase = fields ? currentPhase(fields).phase : 'live'
  redirect(`/dj/${eventId}/${LANDING[phase]}`)
}
