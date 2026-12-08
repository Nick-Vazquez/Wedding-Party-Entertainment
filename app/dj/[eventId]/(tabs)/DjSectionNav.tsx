'use client'

import type { ReactNode } from 'react'
import { CalendarCheck, Download, CircleHelp, Info, ListMusic, Radio, Users } from 'lucide-react'
import { SectionNav, type SectionNavGroup } from '@/components/patterns/SectionNav'
import type { EventPhase } from '@/lib/domain/eventPhase'

// Built on the client: icons are components, which can't cross from the server layout.
const PHASE_GROUP: Record<EventPhase, string> = { 'pre-event': 'Plan', live: 'Event night', ended: 'Event' }

export default function DjSectionNav({
  eventId,
  phase,
  trivia,
  songRequests,
  planningDot,
  header,
  children,
}: {
  eventId: string
  phase: EventPhase
  trivia: boolean
  songRequests: boolean
  planningDot: boolean
  header: ReactNode
  children: ReactNode
}) {
  const href = (segment: string) => `/dj/${eventId}/${segment}`
  const groups: SectionNavGroup[] = [
    {
      label: 'Plan',
      items: [
        { key: 'planning', label: 'Planning', href: href('planning'), icon: CalendarCheck, dot: planningDot },
        { key: 'guests', label: 'Guests', href: href('guests'), icon: Users },
      ],
    },
    {
      label: 'Event night',
      items: [
        { key: 'live', label: 'Live', href: href('live'), icon: Radio },
        ...(trivia ? [{ key: 'trivia', label: 'Trivia', href: href('trivia'), icon: CircleHelp }] : []),
        ...(songRequests
          ? [{ key: 'song-requests', label: 'Song Requests', href: href('song-requests'), icon: ListMusic }]
          : []),
      ],
    },
    {
      label: 'Event',
      items: [
        { key: 'details', label: 'Details', standaloneLabel: 'Event details', href: href('details'), icon: Info },
        { key: 'export', label: 'Export', href: href('export'), icon: Download },
      ],
    },
  ]

  return (
    <SectionNav groups={groups} currentGroup={PHASE_GROUP[phase]} label="Event sections" header={header}>
      {children}
    </SectionNav>
  )
}
