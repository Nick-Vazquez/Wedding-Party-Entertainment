'use client'

import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'
import { ConfirmDestructive } from '@/components/patterns/ConfirmDestructive'
import { plural, tableDisplayName, unassignConsequence } from '@/lib/domain/guestList'
import { TableSelect } from './TableSelect'
import type { Guest, GuestsActions, Table } from './types'

type FormAction = (formData: FormData) => Promise<ActionResult>

// Runs `then` after a successful action; the dialog or editor reports errors inline.
function onSuccess(action: FormAction, then: () => void): FormAction {
  return async (formData) => {
    const result = await action(formData)
    if (!result?.error) then()
    return result
  }
}

export function GuestEditorBody({
  guest,
  tables,
  tableLabels,
  actions,
  onDirty,
  onDone,
}: {
  guest: Guest
  tables: Table[]
  tableLabels: Map<string, string>
  actions: Pick<GuestsActions, 'updateGuest' | 'deleteGuest'>
  onDirty: () => void
  onDone: () => void
}) {
  const seatedAt = guest.tableId ? tableLabels.get(guest.tableId) : undefined
  return (
    <div className="flex flex-col gap-4">
      <ActionForm action={onSuccess(actions.updateGuest, onDone)} onChange={onDirty} className="flex flex-col gap-3">
        <input type="hidden" name="guestId" value={guest.id} />
        <Label className="flex flex-col items-start gap-1">
          Name
          <Input name="name" defaultValue={guest.name} required autoComplete="off" className="h-11 lg:h-8" />
        </Label>
        <Label className="flex flex-col items-start gap-1">
          Table
          <TableSelect tables={tables} defaultValue={guest.tableId ?? ''} className="w-full" />
        </Label>
        <div className="flex flex-wrap justify-end gap-2">
          <ConfirmDestructive
            title={`Remove ${guest.name}?`}
            consequence={
              <>
                {seatedAt ? `They'll come off ${seatedAt} and ` : "They aren't seated at a table. They'll "}
                no longer show up in the table finder or name search. Song requests they made are kept.
              </>
            }
            confirmLabel="Remove guest"
            pendingLabel="Removing…"
            trigger={
              <Button type="button" variant="outline" className="h-11 lg:h-8">
                Remove
              </Button>
            }
            formAction={onSuccess(actions.deleteGuest, onDone)}
            fields={{ guestId: guest.id }}
          />
          <SubmitButton className="h-11 lg:h-8">Save</SubmitButton>
        </div>
      </ActionForm>
    </div>
  )
}

export function TableEditorBody({
  table,
  seated,
  actions,
  onDirty,
  onSaved,
  onDeleted,
}: {
  table: Table
  seated: number
  actions: Pick<GuestsActions, 'renameTable' | 'uploadFloorplan' | 'deleteTable' | 'tableTriviaAnswers'>
  onDirty: () => void
  onSaved: () => void
  onDeleted: () => void
}) {
  // Keyed by table id at the call site, so this starts at null for each table.
  const [triviaAnswers, setTriviaAnswers] = useState<number | null>(null)
  const { tableTriviaAnswers } = actions
  useEffect(() => {
    let live = true
    tableTriviaAnswers(table.id).then(
      (n) => live && setTriviaAnswers(n),
      () => live && setTriviaAnswers(-1)
    )
    return () => {
      live = false
    }
  }, [table.id, tableTriviaAnswers])

  const name = tableDisplayName(table.label)

  return (
    <div className="flex flex-col gap-6">
      <ActionForm action={onSuccess(actions.renameTable, onSaved)} successMessage="Table renamed." onChange={onDirty} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="tableId" value={table.id} />
        <Label className="flex min-w-0 flex-1 basis-40 flex-col items-start gap-1">
          Label
          <Input name="label" defaultValue={table.label} required autoComplete="off" className="h-11 lg:h-8" />
        </Label>
        <SubmitButton variant="outline" className="h-11 lg:h-8">
          Rename
        </SubmitButton>
      </ActionForm>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Floorplan</h3>
        {table.floorplanUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- user-uploaded storage URL
          <img src={table.floorplanUrl} alt={`${table.label} floorplan`} className="max-h-48 w-full rounded-lg object-contain ring-1 ring-foreground/10" />
        ) : (
          <p className="text-sm text-muted-foreground">No floorplan yet. Guests see it in the table finder.</p>
        )}
        <ActionForm action={actions.uploadFloorplan} successMessage="Floorplan uploaded." className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="tableId" value={table.id} />
          <Input type="file" name="file" accept="image/*" required aria-label="Floorplan image" className="h-auto min-w-0 flex-1 basis-48" />
          <SubmitButton variant="outline" pendingText="Uploading…">
            {table.floorplanUrl ? 'Replace floorplan' : 'Upload floorplan'}
          </SubmitButton>
        </ActionForm>
      </section>

      <div className="flex justify-start border-t pt-4">
        <ConfirmDestructive
          title={`Delete ${name}?`}
          consequence={
            <>
              <p>{unassignConsequence(seated)}</p>
              <TriviaConsequence count={triviaAnswers} />
            </>
          }
          confirmLabel="Delete table"
          pendingLabel="Deleting…"
          trigger={
            <Button type="button" variant="destructive" className="h-11 lg:h-8">
              Delete table
            </Button>
          }
          formAction={onSuccess(actions.deleteTable, onDeleted)}
          fields={{ tableId: table.id }}
        />
      </div>
    </div>
  )
}

// answer_votes cascade with the table (0028), which changes scores and the recap.
function TriviaConsequence({ count }: { count: number | null }) {
  if (count === 0) return null
  if (count === null) return <p className="mt-2">Checking for trivia answers given at this table…</p>
  if (count < 0) return <p className="mt-2">Any trivia answers given at this table are deleted too, and it drops out of scores and the recap.</p>
  return (
    <p className="mt-2">
      {plural(count, 'trivia answer')} given at this table will be deleted too, and it drops out of scores and the recap.
    </p>
  )
}
