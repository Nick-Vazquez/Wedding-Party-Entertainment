import { createGuest, updateGuest, deleteGuest, listGuestsForEvent } from '@/lib/db/guests'
import { listTablesForEvent } from '@/lib/db/tables'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { refresh } from 'next/cache'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogPortal,
  AlertDialogBackdrop,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogClose,
} from '@/components/ui/alert-dialog'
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
                <AlertDialog>
                  <AlertDialogTrigger render={<Button type="button" variant="outline">Remove</Button>} />
                  <AlertDialogPortal>
                    <AlertDialogBackdrop />
                    <AlertDialogPopup>
                      <AlertDialogTitle>Remove {g.name}?</AlertDialogTitle>
                      <AlertDialogDescription>They won&apos;t show up in the table finder or name search anymore.</AlertDialogDescription>
                      <ActionForm action={deleteGuestAction} className="mt-4 flex justify-end gap-2">
                        <input type="hidden" name="guestId" value={g.id} />
                        <AlertDialogClose render={<Button type="button" variant="outline">Cancel</Button>} />
                        <SubmitButton variant="destructive" pendingText="Removing…">
                          Remove
                        </SubmitButton>
                      </ActionForm>
                    </AlertDialogPopup>
                  </AlertDialogPortal>
                </AlertDialog>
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
