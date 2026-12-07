'use client'

import { PeopleEditor, type PeopleLabels, type Person, type PersonField } from '@/components/PeopleEditor'
import type { AnnouncedPerson } from '@/lib/domain/runOfShow'

const COUPLE_LABELS: PeopleLabels = { name: 'Name', phonetic: 'How to say it', role: 'Role', partner: 'Walks in with' }
const COUPLE_FIELDS: PersonField[] = ['phonetic']
const MOMENT_FIELDS: PersonField[] = ['phonetic', 'role', 'partner']

type Props = {
  people: AnnouncedPerson[]
  couple: boolean
  onChange: (people: AnnouncedPerson[]) => void
}

// PeopleEditor emits on blur; the form's own autosave retries, so this never reports failure.
export function PeopleInput({ people, couple, onChange }: Props) {
  return (
    <PeopleEditor
      people={people}
      fields={couple ? COUPLE_FIELDS : MOMENT_FIELDS}
      max={couple ? 4 : 30}
      labels={COUPLE_LABELS}
      onChange={async (next: Person[]) => {
        onChange(next.map((p) => ({ name: p.name, phonetic: p.phonetic ?? '', role: p.role ?? '', partner: p.partner ?? '' })))
        return true
      }}
    />
  )
}
