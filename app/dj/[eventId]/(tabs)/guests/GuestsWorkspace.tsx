'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { RowEditor, RowEditorLayout } from '@/components/patterns/RowEditor'
import { useTier } from '@/components/patterns/useTier'
import { useUrlSelection } from '@/components/patterns/useUrlSelection'
import {
  ALL_GUESTS,
  UNASSIGNED,
  filterByTable,
  filterGuests,
  guestCountsByTable,
  plural,
  tableDisplayName,
  unassignedCount,
  type TableFilter,
} from '@/lib/domain/guestList'
import { TableRail, TablesCard } from './TablesPanel'
import { GuestList } from './GuestList'
import { GuestEditorBody, TableEditorBody } from './Editors'
import type { Guest, GuestsActions, Table } from './types'

type Target = { kind: 'guest' | 'table'; id: string }

// Doc 02. Guests and tables load eagerly on the server; search and the table filter
// run here (D1). The open row is URL state (S7); search and filter are client state (D-21).
export function GuestsWorkspace({
  seating,
  tables,
  guests,
  actions,
}: {
  seating: ReactNode
  tables: Table[]
  guests: Guest[]
  actions: GuestsActions
}) {
  const tier = useTier()
  const [guestParam, setGuestParam] = useUrlSelection('guest')
  const [tableParam, setTableParam] = useUrlSelection('table')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<TableFilter>(ALL_GUESTS)
  const [dirty, setDirty] = useState(false)

  const tableLabels = useMemo(() => new Map(tables.map((t) => [t.id, t.label])), [tables])
  const counts = useMemo(() => guestCountsByTable(guests), [guests])
  const unassigned = useMemo(() => unassignedCount(guests, new Set(tableLabels.keys())), [guests, tableLabels])

  // Phones have no table filter yet (02 decision 6), so a filter picked at a wider tier
  // doesn't silently hide guests there. A deleted table's filter falls back to all.
  const filterValid = filter === ALL_GUESTS || filter === UNASSIGNED || tableLabels.has(filter)
  const activeFilter = tier === 'phone' || !filterValid ? ALL_GUESTS : filter
  const visible = useMemo(
    () => filterGuests(filterByTable(guests, activeFilter), tableLabels, query),
    [guests, activeFilter, tableLabels, query]
  )

  // S7: unsaved edits are never lost silently. Switching rows remounts the editor body.
  const confirmDiscard = () => !dirty || window.confirm('Discard unsaved changes?')

  // One row open at a time: opening a guest closes a table and vice versa.
  const openGuest = (id: string) => {
    if (id !== guestParam && !confirmDiscard()) return
    setDirty(false)
    setTableParam(null)
    setGuestParam(id)
  }
  const openTable = (id: string) => {
    if (id !== tableParam && !confirmDiscard()) return
    setDirty(false)
    setGuestParam(null)
    setTableParam(id)
  }
  const close = () => {
    setDirty(false)
    setGuestParam(null)
    setTableParam(null)
  }

  const openGuestRow = guestParam ? guests.find((g) => g.id === guestParam) : undefined
  const openTableRow = !openGuestRow && tableParam ? tables.find((t) => t.id === tableParam) : undefined
  const target: Target | null = openGuestRow
    ? { kind: 'guest', id: openGuestRow.id }
    : openTableRow
      ? { kind: 'table', id: openTableRow.id }
      : null

  // Keep the last row's content while the sheet or panel animates closed.
  const [shown, setShown] = useState<Target | null>(target)
  if (target && (target.kind !== shown?.kind || target.id !== shown.id)) setShown(target)
  const shownGuest = shown?.kind === 'guest' ? guests.find((g) => g.id === shown.id) : undefined
  const shownTable = shown?.kind === 'table' ? tables.find((t) => t.id === shown.id) : undefined

  const editor = (
    <RowEditor
      open={target !== null}
      onClose={close}
      dirty={dirty}
      title={shownGuest ? shownGuest.name : shownTable ? tableDisplayName(shownTable.label) : ''}
      description={shownTable ? `${plural(counts.get(shownTable.id) ?? 0, 'guest')} seated` : undefined}
    >
      {shownGuest && (
        <GuestEditorBody
          key={shownGuest.id}
          guest={shownGuest}
          tables={tables}
          tableLabels={tableLabels}
          actions={actions}
          onDirty={() => setDirty(true)}
          onDone={close}
        />
      )}
      {shownTable && (
        <TableEditorBody
          key={shownTable.id}
          table={shownTable}
          seated={counts.get(shownTable.id) ?? 0}
          actions={actions}
          onDirty={() => setDirty(true)}
          onSaved={() => setDirty(false)}
          onDeleted={close}
        />
      )}
    </RowEditor>
  )

  const tableProps = {
    tables,
    counts,
    openTableId: target?.kind === 'table' ? target.id : null,
    onOpenTable: openTable,
    addTable: actions.addTable,
  }

  return (
    // S10/S11: stacked below xl; at xl the tables become a ~280px filter rail.
    <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[280px_minmax(0,1fr)] xl:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        {seating}
        {tier === 'wide' ? (
          <TableRail
            {...tableProps}
            filter={activeFilter}
            onFilter={setFilter}
            total={guests.length}
            unassigned={unassigned}
          />
        ) : (
          <TablesCard {...tableProps} />
        )}
      </div>
      <RowEditorLayout editor={editor} editorOpen={target !== null}>
        <GuestList
          tables={tables}
          tableLabels={tableLabels}
          counts={counts}
          total={guests.length}
          unassigned={unassigned}
          visible={visible}
          query={query}
          onQuery={setQuery}
          showFilterSelect={tier === 'desktop'}
          filter={activeFilter}
          onFilter={setFilter}
          addGuest={actions.addGuest}
          openGuestId={target?.kind === 'guest' ? target.id : null}
          onOpenGuest={openGuest}
        />
      </RowEditorLayout>
    </div>
  )
}
