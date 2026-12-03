import { createGuest, updateGuest, deleteGuest, listGuestsForEvent } from '@/lib/db/guests'
import { listTablesForEvent } from '@/lib/db/tables'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { redirect } from 'next/navigation'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

export const instant = false

export default async function GuestsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params

  await requireDjOwnedEvent(eventId)

  const tables = await listTablesForEvent(eventId)
  const guests = await listGuestsForEvent(eventId)

  async function addGuestAction(formData: FormData) {
    'use server'
    const name = String(formData.get('name') ?? '')
    const tableId = String(formData.get('tableId') ?? '') || null
    await createGuest(eventId, name, tableId)
    redirect(`/dj/${eventId}/guests`)
  }

  async function updateGuestAction(formData: FormData) {
    'use server'
    const guestId = String(formData.get('guestId') ?? '')
    const name = String(formData.get('name') ?? '')
    const tableId = String(formData.get('tableId') ?? '') || null
    await updateGuest(guestId, { name, tableId })
    redirect(`/dj/${eventId}/guests`)
  }

  async function deleteGuestAction(formData: FormData) {
    'use server'
    await deleteGuest(String(formData.get('guestId') ?? ''))
    redirect(`/dj/${eventId}/guests`)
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
              <li key={g.id} className="flex flex-wrap items-center gap-2">
                <form action={updateGuestAction} className="flex items-center gap-2">
                  <input type="hidden" name="guestId" value={g.id} />
                  <Input name="name" defaultValue={g.name} required />
                  <select
                    name="tableId"
                    defaultValue={g.tableId ?? ''}
                    className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
                  >
                    <option value="">Unassigned</option>
                    {tables.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <Button type="submit">Save</Button>
                </form>
                <form action={deleteGuestAction}>
                  <input type="hidden" name="guestId" value={g.id} />
                  <Button type="submit" variant="outline">
                    Remove
                  </Button>
                </form>
              </li>
            ))}
          </ul>
          <form action={addGuestAction} className="flex items-center gap-2">
            <Input name="name" placeholder="Guest name" required />
            <select
              name="tableId"
              defaultValue=""
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
            >
              <option value="">Unassigned</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <Button type="submit">Add guest</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
