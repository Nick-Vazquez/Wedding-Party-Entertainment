'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PeopleEditor } from '@/components/PeopleEditor'
import { ConfirmDestructive } from '@/components/patterns/ConfirmDestructive'
import { SongPicker } from '@/components/SongPicker'
import type { TemplateItem } from '@/lib/domain/runOfShowTemplates'
import { parsePlannedTime, VENDORS, type RunOfShowItem, type Vendor } from '@/lib/domain/runOfShow'

export type ItemPatch = Partial<Omit<RunOfShowItem, 'id' | 'position' | 'updatedAt' | 'momentKey'>>

const VENDOR_LABELS: Record<Vendor, string> = {
  photo: 'Photo',
  video: 'Video',
  catering: 'Catering',
  venue: 'Venue',
  coordinator: 'Coordinator',
  officiant: 'Officiant',
}

const TEXTAREA_CLASS =
  'min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30'

export function toTimeInput(minutes: number | null): string {
  if (minutes === null) return ''
  const day = ((minutes % 1440) + 1440) % 1440
  return `${String(Math.floor(day / 60)).padStart(2, '0')}:${String(day % 60).padStart(2, '0')}`
}

function TextField({
  label,
  value,
  maxLength,
  multiline,
  required,
  onCommit,
}: {
  label: string
  value: string
  maxLength: number
  multiline?: boolean
  required?: boolean
  onCommit: (next: string) => void
}) {
  const [draft, setDraft] = React.useState(value)
  const id = React.useId()
  const commit = () => {
    if (required && draft.trim() === '') return setDraft(value)
    if (draft !== value) onCommit(draft)
  }
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <textarea
          id={id}
          className={TEXTAREA_CLASS}
          value={draft}
          maxLength={maxLength}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
        />
      ) : (
        <Input id={id} value={draft} maxLength={maxLength} onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
      )}
    </div>
  )
}

type Props = {
  item: RunOfShowItem
  // Planned time of the nearest earlier timed item (or the event start); disambiguates past-midnight times.
  after: number | null
  onPatch: (patch: ItemPatch) => Promise<boolean>
  onShift: (deltaMinutes: number) => Promise<void>
  moments: TemplateItem[]
  onAddBelow: (moment: TemplateItem | null) => void
  onDuplicate: () => void
  onDelete: () => void
}

export function RunOfShowItemEditor({ item, after, onPatch, onShift, moments, onAddBelow, onDuplicate, onDelete }: Props) {
  const [time, setTime] = React.useState(toTimeInput(item.plannedMinutes))
  const [shiftAfter, setShiftAfter] = React.useState(true)
  const [addBelowOpen, setAddBelowOpen] = React.useState(false)
  const timeDirty = time !== toTimeInput(item.plannedMinutes)
  const pending = time === '' ? null : parsePlannedTime(time, after)
  const delta = pending !== null && item.plannedMinutes !== null ? pending - item.plannedMinutes : null
  const shiftLabel = delta ? `Shift the items after this by ${delta > 0 ? '+' : '-'}${Math.abs(delta)} min` : 'Shift the items after this'

  // One edit = one PATCH + one shift, even when Enter and blur both fire.
  const committing = React.useRef(false)

  async function commitTime() {
    if (!timeDirty || committing.current) return
    committing.current = true
    try {
      await applyTime()
    } finally {
      committing.current = false
    }
  }

  async function applyTime() {
    const next = time === '' ? null : parsePlannedTime(time, after)
    if (time !== '' && next === null) return setTime(toTimeInput(item.plannedMinutes))
    const previous = item.plannedMinutes
    if (!(await onPatch({ plannedMinutes: next }))) return setTime(toTimeInput(previous))
    if (shiftAfter && previous !== null && next !== null && next !== previous) await onShift(next - previous)
  }

  return (
    <div role="group" aria-label={`Edit ${item.title}`} className="flex flex-col gap-4">
      <TextField label="Title" value={item.title} maxLength={120} required onCommit={(title) => onPatch({ title })} />

      <div className="flex flex-wrap items-end gap-4">
        <div
          className="flex flex-wrap items-end gap-3"
          onBlur={(e) => {
            // Moving to the shift toggle must not commit before the DJ has chosen.
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void commitTime()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type === 'time') void commitTime()
          }}
        >
          <div className="flex flex-col gap-1">
            <Label htmlFor={`time-${item.id}`}>Time</Label>
            <Input
              id={`time-${item.id}`}
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-36"
            />
          </div>
          {timeDirty && (
            <>
              {/* mousedown is prevented so clicking the toggle never blurs (and commits) the time field. */}
              <label className="flex items-center gap-2 pb-1.5 text-sm" onMouseDown={(e) => e.preventDefault()}>
                <input type="checkbox" checked={shiftAfter} onChange={(e) => setShiftAfter(e.target.checked)} />
                {shiftLabel}
              </label>
              <Button
                type="button"
                size="sm"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void commitTime()}
              >
                Apply time
              </Button>
            </>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`duration-${item.id}`}>Duration (min)</Label>
          <Input
            id={`duration-${item.id}`}
            type="number"
            min={0}
            defaultValue={item.durationMinutes ?? ''}
            className="w-28"
            onBlur={(e) => {
              const raw = e.target.value.trim()
              const next = raw === '' ? null : Math.max(0, Math.trunc(Number(raw)))
              if (next !== null && Number.isNaN(next)) return
              if (next !== item.durationMinutes) void onPatch({ durationMinutes: next })
            }}
          />
        </div>
        <label className="flex items-center gap-2 pb-1.5 text-sm">
          <input type="checkbox" checked={item.pinned} onChange={(e) => onPatch({ pinned: e.target.checked })} />
          Pinned time
        </label>
      </div>

      <TextField label="Cue" value={item.cue ?? ''} maxLength={200} onCommit={(cue) => onPatch({ cue })} />

      <section aria-label="Song" className="flex flex-col gap-2">
        <h4 className="text-sm font-medium">Song</h4>
        {item.song && (
          <p className="flex items-center gap-2 text-sm">
            <span className="min-w-0 truncate">
              {item.song.title} <span className="text-muted-foreground">{item.song.artist}</span>
            </span>
            <Button type="button" variant="outline" size="xs" onClick={() => onPatch({ song: null })}>
              Clear song
            </Button>
          </p>
        )}
        <SongPicker onPick={(song) => void onPatch({ song })} />
        <TextField
          label="Song note"
          value={item.songNote ?? ''}
          maxLength={200}
          onCommit={(songNote) => onPatch({ songNote })}
        />
      </section>

      <section aria-label="Announced people" className="flex flex-col gap-2">
        <h4 className="text-sm font-medium">Announced people</h4>
        <PeopleEditor people={item.people} onChange={(people) => onPatch({ people: people.map(withAllFields) })} />
      </section>

      <TextField label="Script" value={item.script ?? ''} maxLength={4000} multiline onCommit={(script) => onPatch({ script })} />

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">Vendors</legend>
        <div className="flex flex-wrap gap-3">
          {VENDORS.map((v) => (
            <label key={v} className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                checked={item.vendors.includes(v)}
                onChange={(e) =>
                  onPatch({ vendors: e.target.checked ? [...item.vendors, v] : item.vendors.filter((x) => x !== v) })
                }
              />
              {VENDOR_LABELS[v]}
            </label>
          ))}
        </div>
      </fieldset>
      <TextField
        label="Vendor notes"
        value={item.vendorNotes ?? ''}
        maxLength={2000}
        multiline
        onCommit={(vendorNotes) => onPatch({ vendorNotes })}
      />
      <TextField
        label="DJ notes"
        value={item.djNotes ?? ''}
        maxLength={2000}
        multiline
        onCommit={(djNotes) => onPatch({ djNotes })}
      />

      {addBelowOpen && (
        <ul aria-label="Add below" className="flex flex-wrap gap-2">
          {moments.map((m) => (
            <li key={m.momentKey}>
              <Button type="button" variant="secondary" size="sm" onClick={() => onAddBelow(m)}>
                {m.title}
              </Button>
            </li>
          ))}
          <li>
            <Button type="button" variant="secondary" size="sm" onClick={() => onAddBelow(null)}>
              Custom moment
            </Button>
          </li>
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setAddBelowOpen((o) => !o)}>
          Add below
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onDuplicate}>
          Duplicate
        </Button>
        {/* S14 */}
        <ConfirmDestructive
          title={`Delete ${item.title}?`}
          consequence={
            item.momentKey
              ? 'Its time, song, people, script and notes go with it, and questionnaire answers for this moment have nowhere to land until it is added back.'
              : 'Its time, song, people, script and notes go with it.'
          }
          confirmLabel="Delete item"
          onConfirm={onDelete}
          trigger={
            <Button type="button" variant="destructive" size="sm">
              Delete
            </Button>
          }
        />
      </div>
    </div>
  )
}

function withAllFields(p: { name: string; phonetic?: string; role?: string; partner?: string }) {
  return { name: p.name, phonetic: p.phonetic ?? '', role: p.role ?? '', partner: p.partner ?? '' }
}
