'use client'

import { Suspense, type ReactNode } from 'react'
import { SubTabs } from '@/components/patterns/SubTabs'
import { TargetHighlightProvider } from '@/components/patterns/TargetHighlight'
import { PLANNING_TABS } from '@/lib/domain/planningTargets'
import { ChangesBanner, ChangesProvider, type PanelChange } from './ChangesPanel'

export function PlanningShell({
  eventId,
  changes,
  children,
}: {
  eventId: string
  changes: PanelChange[]
  children: ReactNode
}) {
  const pendingTabs = new Set(changes.map((c) => c.target.tab))
  const tabs = PLANNING_TABS.map((t) => ({
    key: t.key,
    label: t.label,
    href: `/dj/${eventId}/planning/${t.key}`,
    dot: pendingTabs.has(t.key),
  }))

  return (
    <TargetHighlightProvider>
      <ChangesProvider eventId={eventId} changes={changes}>
        <main className="flex flex-col gap-4">
          <SubTabs label="Planning" items={tabs} />
          {/* ChangesBanner reads the row params (useSearchParams). */}
          <Suspense>
            <ChangesBanner />
          </Suspense>
          {children}
        </main>
      </ChangesProvider>
    </TargetHighlightProvider>
  )
}
