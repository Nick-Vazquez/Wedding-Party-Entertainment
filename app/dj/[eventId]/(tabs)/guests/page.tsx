import { createGuest, updateGuest, deleteGuest, listGuestsForEvent } from '@/lib/db/guests'
import { listTablesForEvent } from '@/lib/db/tables'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { refresh } from 'next/cache'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { ConfirmDestructive } from '@/components/patterns/ConfirmDestructive'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'

export const instant = false

function TableSelect({ tables, defaultValue }: { tables: { id: string; label: string }[]; defaultValue: string }) {
  return (
    <select
      name="tableId"
      aria-label="Table"
      defaultValue={defaultValue}
      className="h-8 min-w-0 flex-1 basis-32 rounded-lg border border-input bg-transparent px-2.5 text-sm sm:flex-none"
    >
      <option value="">Unassigned</option>
      {tables.map((t) => (
        <option key={t.id} value={t.id}>
          {t.label}
        </option>
      ))}
    </select>
  )
}

// Saves report inline and refresh instead of redirecting, so saving one guest
// never discards unsaved edits to another.
export default async function GuestsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params

  await requireDjOwnedEvent(eventId)

  const tables = await listTablesForEvent(eventId)
  const guests = await listGuestsForEvent(eventId)
  const tableLabels = new Map(tables.map((t) => [t.id, t.label]))

  async function addGuestAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const name = String(formData.get('name') ?? '')
    const tableId = String(formData.get('tableId') ?? '') || null
    await createGuest(eventId, name, tableId)
    refresh()
  }

  async function updateGuestAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const guestId = String(formData.get('guestId') ?? '')
    const name = String(formData.get('name') ?? '')
    const tableId = String(formData.get('tableId') ?? '') || null
    await updateGuest(guestId, { name, tableId })
    refresh()
  }

  async function deleteGuestAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await deleteGuest(String(formData.get('guestId') ?? ''))
    refresh()
  }

  return (
    <main>
      <Card>
        <CardHeader>
          <CardTitle>Guests</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ul className="flex flex-col gap-3">
            {guests.map((g) => (
              <li key={g.id} className="flex flex-wrap items-start gap-2 border-b pb-3 sm:border-0 sm:pb-0">
                <ActionForm action={updateGuestAction} className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <input type="hidden" name="guestId" value={g.id} />
                  <Input name="name" aria-label="Guest name" defaultValue={g.name} required className="min-w-0 flex-1 basis-48" />
                  <TableSelect tables={tables} defaultValue={g.tableId ?? ''} />
                  <SubmitButton>Save</SubmitButton>
                </ActionForm>
                <ConfirmDestructive
                  title={`Remove ${g.name}?`}
                  consequence={
                    <>
                      {g.tableId && tableLabels.has(g.tableId)
                        ? `They'll come off ${tableLabels.get(g.tableId)} and `
                        : "They aren't seated at a table. They'll "}
                      no longer show up in the table finder or name search. Song requests they made are kept.
                    </>
                  }
                  confirmLabel="Remove guest"
                  pendingLabel="Removing…"
                  trigger={<Button type="button" variant="outline">Remove</Button>}
                  formAction={deleteGuestAction}
                  fields={{ guestId: g.id }}
                />
              </li>
            ))}
          </ul>
          <ActionForm action={addGuestAction} successMessage="Guest added." className="flex flex-wrap items-center gap-2">
            <Input name="name" placeholder="Guest name" required className="min-w-0 flex-1 basis-48" />
            <TableSelect tables={tables} defaultValue="" />
            <SubmitButton pendingText="Adding…">Add guest</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
    </main>
  )
}
