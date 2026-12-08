'use client'

import { ChevronRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'
import { BoundedList } from '@/components/patterns/BoundedList'
import { ALL_GUESTS, UNASSIGNED, plural, type TableFilter } from '@/lib/domain/guestList'
import { cn } from '@/lib/utils'
import type { Table } from './types'

const rowClass =
  'flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg px-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 lg:min-h-9'

type Shared = {
  tables: Table[]
  counts: Map<string, number>
  openTableId: string | null
  onOpenTable: (id: string) => void
  addTable: (formData: FormData) => Promise<ActionResult>
}

function AddTableForm({ addTable }: { addTable: Shared['addTable'] }) {
  return (
    <ActionForm action={addTable} successMessage="Table added." className="flex flex-wrap items-center gap-2">
      <Input name="label" aria-label="Table label" placeholder="Table label" required className="h-11 min-w-0 flex-1 basis-32 lg:h-8" />
      <SubmitButton pendingText="Adding…" className="h-11 lg:h-8">
        Add table
      </SubmitButton>
    </ActionForm>
  )
}

function NoTables() {
  return <p className="text-sm text-muted-foreground">No tables yet. Seating, the table finder and trivia scores all need them.</p>
}

// Phone and Desktop: read-only rows (S4); tapping one opens its editor.
export function TablesCard({ tables, counts, openTableId, onOpenTable, addTable }: Shared) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tables ({tables.length})</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {tables.length === 0 ? (
          <NoTables />
        ) : (
          <BoundedList aria-label="Tables" maxHeightClassName="max-h-[40dvh]">
            <ul className="flex flex-col">
              {tables.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => onOpenTable(t.id)}
                    aria-current={t.id === openTableId || undefined}
                    className={cn(rowClass, 'aria-[current]:bg-muted')}
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">{t.label}</span>
                    {t.floorplanUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- user-uploaded storage URL, small thumbnail
                      <img src={t.floorplanUrl} alt="" className="h-7 w-10 shrink-0 rounded object-cover" />
                    ) : (
                      <span className="w-10 shrink-0 text-center text-muted-foreground">—</span>
                    )}
                    <span className="w-20 shrink-0 text-right text-muted-foreground tabular-nums">
                      {plural(counts.get(t.id) ?? 0, 'guest')}
                    </span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          </BoundedList>
        )}
        <AddTableForm addTable={addTable} />
      </CardContent>
    </Card>
  )
}

// Wide (02 D7): the tables become a filter rail onto the guest list. A row filters;
// its › opens the table editor.
export function TableRail({
  tables,
  counts,
  openTableId,
  onOpenTable,
  addTable,
  filter,
  onFilter,
  total,
  unassigned,
}: Shared & { filter: TableFilter; onFilter: (f: TableFilter) => void; total: number; unassigned: number }) {
  const filterButton = (value: TableFilter, label: string, count: number) => (
    <button
      type="button"
      onClick={() => onFilter(value)}
      aria-pressed={filter === value}
      className={cn(rowClass, 'aria-pressed:bg-muted aria-pressed:font-medium')}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="shrink-0 text-muted-foreground tabular-nums">{count}</span>
    </button>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tables ({tables.length})</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <nav aria-label="Filter guests by table" className="flex flex-col gap-3">
          <div className="flex flex-col">
            {filterButton(ALL_GUESTS, 'All guests', total)}
            {filterButton(UNASSIGNED, 'Unassigned', unassigned)}
          </div>
          {tables.length === 0 ? (
            <NoTables />
          ) : (
            <BoundedList aria-label="Tables" maxHeightClassName="max-h-[50dvh]">
              <ul className="flex flex-col">
                {tables.map((t) => (
                  <li key={t.id} className={cn('flex items-center rounded-lg', t.id === openTableId && 'ring-1 ring-ring/40')}>
                    {filterButton(t.id, t.label, counts.get(t.id) ?? 0)}
                    <button
                      type="button"
                      onClick={() => onOpenTable(t.id)}
                      aria-label={`Edit ${t.label}`}
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <ChevronRight aria-hidden className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </BoundedList>
          )}
        </nav>
        <AddTableForm addTable={addTable} />
      </CardContent>
    </Card>
  )
}
