'use client'

import * as React from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PeopleEditor } from '@/components/PeopleEditor'
import { HIGHLIGHT_CLASS, useTargetHighlight } from '@/components/patterns/TargetHighlight'
import { targetKey } from '@/lib/domain/planningTargets'
import { cn } from '@/lib/utils'
import { parsePlannedTime } from '@/lib/domain/runOfShow'
import type { Planning } from '@/lib/domain/planning'
import { toTimeInput } from './RunOfShowItemEditor'

type Props = {
  planning: Planning
  startMinutes: number | null
  onSave: (edit: PlanningEdit) => Promise<boolean>
}

// Only the edited field is named; the owner merges it into the latest local planning.
export type PlanningEdit = {
  couplePeople?: Planning['couple']['people']
  introduction?: string
  venueAndContacts?: string
  hardStop?: number | null
}

export function PlanningHeaderForm({ planning, startMinutes, onSave }: Props) {
  const [intro, setIntro] = React.useState(planning.couple.introduction)
  const [venue, setVenue] = React.useState(planning.venueAndContacts)
  const [hardStop, setHardStop] = React.useState(toTimeInput(planning.hardStop))
  // The couple's names and introduction are a target of the changes rail.
  const { attach: coupleRef, highlighted: coupleHighlighted, targetProps: coupleTarget } = useTargetHighlight<HTMLDivElement>(
    targetKey.couple()
  )

  return (
    <section aria-label="Event details" className="flex flex-col gap-4">
      <div
        ref={coupleRef}
        {...coupleTarget}
        className={cn('-m-2 flex flex-col gap-2 rounded-lg p-2', coupleHighlighted && HIGHLIGHT_CLASS)}
      >
        <h3 className="text-sm font-medium">Couple</h3>
        <PeopleEditor
          people={planning.couple.people}
          fields={['phonetic']}
          max={4}
          onChange={(people) =>
            onSave({ couplePeople: people.map((p) => ({ name: p.name, phonetic: p.phonetic ?? '' })) })
          }
        />
        <div className="flex flex-col gap-1">
          <Label htmlFor="couple-intro">Introduction</Label>
          <Input
            id="couple-intro"
            value={intro}
            maxLength={200}
            onChange={(e) => setIntro(e.target.value)}
            onBlur={() => {
              if (intro !== planning.couple.introduction) void onSave({ introduction: intro })
            }}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="venue-contacts">Venue and contacts</Label>
        <textarea
          id="venue-contacts"
          className="min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
          value={venue}
          maxLength={2000}
          onChange={(e) => setVenue(e.target.value)}
          onBlur={() => {
            if (venue !== planning.venueAndContacts) void onSave({ venueAndContacts: venue })
          }}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="hard-stop">Hard stop</Label>
        <Input
          id="hard-stop"
          type="time"
          value={hardStop}
          className="w-36"
          onChange={(e) => setHardStop(e.target.value)}
          onBlur={() => {
            const next = hardStop === '' ? null : parsePlannedTime(hardStop, startMinutes)
            if (hardStop !== '' && next === null) return setHardStop(toTimeInput(planning.hardStop))
            if (next !== planning.hardStop) void onSave({ hardStop: next })
          }}
        />
      </div>
    </section>
  )
}
