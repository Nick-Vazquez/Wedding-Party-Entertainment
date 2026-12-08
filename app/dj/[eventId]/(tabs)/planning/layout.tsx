import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { loadPendingChanges } from '@/lib/db/questionnaireApply'
import { fingerprintAnswer } from '@/lib/domain/questionnaireApply'
import { changeTarget } from '@/lib/domain/planningTargets'
import type { PanelChange } from './ChangesPanel'
import { PlanningShell } from './PlanningShell'

export const instant = false

// Doc 03 option D: sub-tabs (one route each) under a shared shell that owns the couple's
// pending changes, so the inbox and its row highlights survive switching sub-tabs.
export default async function PlanningLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ eventId: string }>
}) {
  const { eventId } = await params
  const { supabase } = await requireDjOwnedEvent(eventId)
  const pending = await loadPendingChanges(supabase, eventId)

  const changes: PanelChange[] = (pending?.changes ?? []).map((c) => ({
    questionId: c.change.questionId,
    label: c.change.label,
    before: c.change.before,
    after: c.change.after,
    descriptions: c.descriptions,
    placeable: c.placeable,
    unplaceableReason: c.unplaceableReason,
    fingerprint: fingerprintAnswer(c.change.after),
    target: changeTarget(c.change.questionId, c.actions),
  }))

  return (
    <PlanningShell eventId={eventId} changes={changes}>
      {children}
    </PlanningShell>
  )
}
