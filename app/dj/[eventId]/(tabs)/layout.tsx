import Link from 'next/link'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getEnabledApps } from '@/lib/db/eventApps'
import { getEventPhaseFields } from '@/lib/db/eventPhaseFields'
import { hasPendingChanges } from '@/lib/db/questionnaireApply'
import { currentPhase } from '@/lib/guestPhase'
import EndEventControl from './EndEventControl'
import DjSectionNav from './DjSectionNav'

export default async function DjEventTabsLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ eventId: string }>
}) {
  const { eventId } = await params
  const { supabase, event } = await requireDjOwnedEvent(eventId)
  const [enabledApps, planningDot, phaseFields] = await Promise.all([
    getEnabledApps(eventId),
    hasPendingChanges(supabase, eventId),
    getEventPhaseFields(eventId),
  ])
  // Orders the phone drawer only; the guest-page phase override counts, as it does for the entry redirect.
  const phase = phaseFields ? currentPhase(phaseFields).phase : 'live'

  // D-30: no global reading width. Form pages cap themselves; workspaces use the full width.
  return (
    <div className="mx-auto w-full max-w-screen-2xl p-4">
      <DjSectionNav
        eventId={eventId}
        phase={phase}
        trivia={enabledApps.includes('trivia')}
        songRequests={enabledApps.includes('song_requests')}
        planningDot={planningDot}
        header={
          <div className="flex flex-col gap-1">
            <Link href="/dj" className="text-sm text-muted-foreground hover:underline">
              ← Back to events
            </Link>
            <h1 className="text-xl font-semibold">
              {event.name} <span className="text-muted-foreground">({event.joinCode})</span>
            </h1>
            <EndEventControl eventId={eventId} />
          </div>
        }
      >
        {children}
      </DjSectionNav>
    </div>
  )
}
