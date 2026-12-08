'use client'

import { useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'
import { BoundedList } from '@/components/patterns/BoundedList'
import { ClearableInput } from '@/components/patterns/ClearableInput'
import { ALL_GUESTS, UNASSIGNED, guestsHeading, type TableFilter } from '@/lib/domain/guestList'
import { cn } from '@/lib/utils'
import { TableSelect } from './TableSelect'
import type { Guest, Table } from './types'

type Props = {
  tables: Table[]
  tableLabels: Map<string, string>
  counts: Map<string, number>
  total: number
  unassigned: number
  visible: Guest[]
  query: string
  onQuery: (q: string) => void
  /** Desktop tier only: the rail collapsed into a select (S11). */
  showFilterSelect: boolean
  filter: TableFilter
  onFilter: (f: TableFilter) => void
  addGuest: (formData: FormData) => Promise<ActionResult>
  openGuestId: string | null
  onOpenGuest: (id: string) => void
}

export function GuestList(props: Props) {
  const { tables, tableLabels, counts, total, unassigned, visible, query, filter } = props
  const q = query.trim()
  const filterTable = filter !== ALL_GUESTS && filter !== UNASSIGNED ? filter : null
  const [addName, setAddName] = useState('')
  const addNameRef = useRef<HTMLInputElement>(null)
  // D3: searching first and adding on a miss is how a DJ avoids duplicates.
  const prefillAdd = (name: string) => {
    setAddName(name)
    addNameRef.current?.focus()
  }

  const controls = (
    <div className="flex flex-col gap-2">
      <ClearableInput
        value={query}
        onValueChange={props.onQuery}
        clearLabel="Clear guest search"
        placeholder="Search guests or tables"
        aria-label="Search guests or tables"
        autoComplete="off"
        enterKeyHint="search"
      />
      {props.showFilterSelect && (
        <select
          aria-label="Filter by table"
          value={filter}
          onChange={(e) => props.onFilter(e.target.value)}
          className="h-8 min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-sm"
        >
          <option value={ALL_GUESTS}>All guests ({total})</option>
          <option value={UNASSIGNED}>Unassigned ({unassigned})</option>
          {tables.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label} ({counts.get(t.id) ?? 0})
            </option>
          ))}
        </select>
      )}
      <ActionForm
        action={async (formData) => {
          const result = await props.addGuest(formData)
          if (!result?.error) setAddName('')
          return result
        }}
        successMessage="Guest added."
        className="flex flex-wrap items-center gap-2"
      >
        <Input
          ref={addNameRef}
          name="name"
          aria-label="Guest name"
          placeholder="Guest name"
          required
          autoComplete="off"
          value={addName}
          onChange={(e) => setAddName(e.target.value)}
          className="h-11 min-w-0 flex-1 basis-40 lg:h-8"
        />
        {/* Keyed so a new rail/select filter becomes the default table for the next add. */}
        <TableSelect key={filterTable ?? ''} tables={tables} defaultValue={filterTable ?? ''} className="flex-1 basis-28 sm:flex-none" />
        <SubmitButton pendingText="Adding…" className="h-11 lg:h-8">
          Add guest
        </SubmitButton>
      </ActionForm>
    </div>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>{guestsHeading(total, unassigned)}</CardTitle>
      </CardHeader>
      <CardContent>
        <BoundedList aria-label="Guests" controls={controls}>
          {visible.length > 0 ? (
            <ul className="flex flex-col">
              {visible.map((g) => {
                const label = g.tableId ? tableLabels.get(g.tableId) : undefined
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      onClick={() => props.onOpenGuest(g.id)}
                      aria-current={g.id === props.openGuestId || undefined}
                      className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg px-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current]:bg-muted lg:min-h-9"
                    >
                      <span className="min-w-0 flex-1 truncate">{g.name}</span>
                      <span className={cn('max-w-[40%] shrink-0 truncate', label ? 'text-muted-foreground' : 'text-muted-foreground/60')}>
                        {label ?? '—'}
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState q={q} total={total} filter={filter} filterLabel={filterTable ? tableLabels.get(filterTable) : undefined} onAdd={prefillAdd} />
          )}
        </BoundedList>
      </CardContent>
    </Card>
  )
}

// "Empty states point to the fix" (candidate standard).
function EmptyState({
  q,
  total,
  filter,
  filterLabel,
  onAdd,
}: {
  q: string
  total: number
  filter: TableFilter
  filterLabel?: string
  onAdd: (name: string) => void
}) {
  if (q) {
    return (
      <div className="flex flex-col items-start gap-2 px-2 py-3 text-sm">
        <p className="text-muted-foreground">{`No guests match "${q}"`}</p>
        <Button
          type="button"
          variant="outline"
          onClick={() => onAdd(q)}
        >
          {`Add "${q}" as a guest`}
        </Button>
      </div>
    )
  }
  const text =
    total === 0
      ? 'No guests yet. Add the first one above.'
      : filter === UNASSIGNED
        ? 'Everyone has a table.'
        : `Nobody is seated at ${filterLabel ?? 'this table'} yet.`
  return <p className="px-2 py-3 text-sm text-muted-foreground">{text}</p>
}
