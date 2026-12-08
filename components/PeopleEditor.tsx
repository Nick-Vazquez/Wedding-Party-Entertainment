'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export type PersonField = 'phonetic' | 'role' | 'partner'
export type Person = { name: string; phonetic?: string; role?: string; partner?: string }

export type PeopleLabels = Record<'name' | PersonField, string>
const DJ_LABELS: PeopleLabels = { name: 'Name', phonetic: 'Phonetic', role: 'Role', partner: 'Partner' }
const MAX_LENGTH: Record<PersonField, number> = { phonetic: 120, role: 80, partner: 120 }

type Props = {
  people: Person[]
  onChange: (people: Person[]) => Promise<boolean>
  fields?: PersonField[]
  max?: number
  labels?: Partial<PeopleLabels>
}

// Emits only `name` plus the visible fields, and only entries with a name, so strict
// consumers (the couple block) never receive keys they don't accept.
function emit(rows: Person[], fields: PersonField[]): Person[] {
  return rows
    .filter((r) => r.name.trim() !== '')
    .map((r) => {
      const out: Person = { name: r.name.trim() }
      for (const f of fields) out[f] = r[f] ?? ''
      return out
    })
}

const ALL_FIELDS: PersonField[] = ['phonetic', 'role', 'partner']

export function PeopleEditor({ people, onChange, fields = ALL_FIELDS, max = 30, labels }: Props) {
  const label = { ...DJ_LABELS, ...labels }
  const [rows, setRows] = React.useState<Person[]>(people)
  const lastEmitted = React.useRef(JSON.stringify(emit(people, fields)))

  function commit(next: Person[]) {
    const out = emit(next, fields)
    const key = JSON.stringify(out)
    if (key === lastEmitted.current) return
    lastEmitted.current = key
    void onChange(out).then((ok) => {
      if (!ok) lastEmitted.current = "" // resend on the next blur
    })
  }

  function update(i: number, patch: Partial<Person>) {
    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  }

  return (
    <div className="flex flex-col gap-2">
      {rows.map((row, i) => (
        <div
          key={i}
          role="group"
          aria-label={`Person ${i + 1}`}
          className="flex flex-wrap items-center gap-2"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) commit(rows)
          }}
        >
          <Input
            value={row.name}
            onChange={(e) => update(i, { name: e.target.value })}
            placeholder={label.name}
            aria-label={label.name}
            maxLength={120}
            className="min-w-32 flex-1"
          />
          {fields.map((f) => (
            <Input
              key={f}
              value={row[f] ?? ''}
              onChange={(e) => update(i, { [f]: e.target.value })}
              placeholder={label[f]}
              aria-label={label[f]}
              maxLength={MAX_LENGTH[f]}
              className="min-w-32 flex-1"
            />
          ))}
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={`Remove person ${i + 1}`}
            onClick={() => {
              const next = rows.filter((_, j) => j !== i)
              setRows(next)
              commit(next)
            }}
          >
            ✕
          </Button>
        </div>
      ))}
      {rows.length < max && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => setRows([...rows, { name: '' }])}
        >
          Add person
        </Button>
      )}
    </div>
  )
}
