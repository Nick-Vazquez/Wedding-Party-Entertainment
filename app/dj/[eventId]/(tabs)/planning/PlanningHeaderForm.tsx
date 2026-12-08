'use client'

import * as React from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PeopleEditor } from '@/components/PeopleEditor'
import { HIGHLIGHT_CLASS, useTargetHighlight } from '@/components/patterns/TargetHighlight'
import { targetKey } from '@/lib/domain/planningTargets'
import { cn } from '@/lib/utils'
import { parsePlannedTime } from '@/lib/domain/runOfShow'
import { CONTACT_NAME_MAX, NOTES_MAX, PHONE_MAX, isValidPhone, type Planning } from '@/lib/domain/planning'
import { toTimeInput } from './RunOfShowItemEditor'

type Props = {
  planning: Planning
  startMinutes: number | null
  onSave: (edit: PlanningEdit) => Promise<boolean>
}

// Only the edited field is named; the owner merges it into the latest local planning.
export type PlanningEdit = Partial<Omit<Planning, 'couple'>> & {
  couplePeople?: Planning['couple']['people']
  introduction?: string
}

type TextKey = 'venueName' | 'venueAddress' | 'contactName' | 'contactPhone'

const TEXTAREA_CLASS =
  'min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30'

// Commits on blur when changed; `validate` returning false keeps the draft and shows `invalidMessage`.
function TextField({
  id,
  label,
  field,
  planning,
  onSave,
  maxLength,
  type,
  autoComplete,
  validate,
  invalidMessage,
}: {
  id: string
  label: string
  field: TextKey
  planning: Planning
  onSave: Props['onSave']
  maxLength: number
  type?: string
  autoComplete?: string
  validate?: (v: string) => boolean
  invalidMessage?: string
}) {
  const [value, setValue] = React.useState(planning[field])
  const [invalid, setInvalid] = React.useState(false)
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        autoComplete={autoComplete}
        value={value}
        maxLength={maxLength}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(e) => {
          setValue(e.target.value)
          setInvalid(false)
        }}
        onBlur={() => {
          const next = value.trim()
          setValue(next)
          if (validate && !validate(next)) return setInvalid(true)
          if (next !== planning[field]) void onSave({ [field]: next })
        }}
      />
      {invalid && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {invalidMessage}
        </p>
      )}
    </div>
  )
}

export function PlanningHeaderForm({ planning, startMinutes, onSave }: Props) {
  const [intro, setIntro] = React.useState(planning.couple.introduction)
  const [notes, setNotes] = React.useState(planning.notes)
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
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Venue</h3>
        <TextField id="venue-name" label="Venue name" field="venueName" planning={planning} onSave={onSave} maxLength={200} />
        <TextField
          id="venue-address"
          label="Address"
          field="venueAddress"
          planning={planning}
          onSave={onSave}
          maxLength={500}
          autoComplete="street-address"
        />
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Contact</h3>
        <TextField id="contact-name" label="Contact name" field="contactName" planning={planning} onSave={onSave} maxLength={CONTACT_NAME_MAX} />
        <TextField
          id="contact-phone"
          label="Phone number"
          field="contactPhone"
          planning={planning}
          onSave={onSave}
          maxLength={PHONE_MAX}
          type="tel"
          autoComplete="tel"
          validate={isValidPhone}
          invalidMessage="Enter a phone number with at least 7 digits."
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="planning-notes">Notes</Label>
        <textarea
          id="planning-notes"
          className={TEXTAREA_CLASS}
          value={notes}
          maxLength={NOTES_MAX}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => {
            if (notes !== planning.notes) void onSave({ notes })
          }}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={planning.notesOnPrintouts}
            onChange={(e) => void onSave({ notesOnPrintouts: e.target.checked })}
          />
          Include notes on printouts
        </label>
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
