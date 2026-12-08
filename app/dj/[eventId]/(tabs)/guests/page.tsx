import { Suspense } from 'react'
import { refresh } from 'next/cache'
import { createGuest, updateGuest, deleteGuest, listGuestsForEvent } from '@/lib/db/guests'
import { createTable, deleteTable, listTablesForEvent, renameTable, updateTableFloorplanUrl } from '@/lib/db/tables'
import { countVotesForTable } from '@/lib/db/answerVotes'
import { updateEventBranding } from '@/lib/db/events'
import { uploadFloorplan } from '@/lib/storage/floorplans'
import { checkImage, MAX_FLOORPLAN_BYTES } from '@/lib/storage/checkImage'
import { parseBranding } from '@/lib/domain/branding'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import type { ActionResult } from '@/components/ActionForm'
import { SeatingCard } from './SeatingCard'
import { GuestsWorkspace } from './GuestsWorkspace'

export const instant = false

const field = (formData: FormData, name: string) => String(formData.get(name) ?? '').trim()

// Every action reports inline and refreshes instead of redirecting, so a save
// never discards unsaved edits elsewhere on the page.
export default async function GuestsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params

  const { userId, supabase } = await requireDjOwnedEvent(eventId)

  const [tables, guests, { data: eventSettings }] = await Promise.all([
    listTablesForEvent(eventId),
    listGuestsForEvent(eventId),
    supabase.from('events').select('branding').eq('id', eventId).single(),
  ])
  const { seatingPublished } = parseBranding(eventSettings?.branding)

  async function setSeatingPublishedAction(formData: FormData): Promise<ActionResult> {
    'use server'
    // A patch of this one key, so the Settings "Guest pages" save can't reset it (or vice versa).
    await updateEventBranding(eventId, { seatingPublished: formData.get('seatingPublished') === 'on' })
    refresh()
  }

  async function addGuestAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const name = field(formData, 'name')
    if (!name) return { error: 'Guest name is required.' }
    await createGuest(eventId, name, field(formData, 'tableId') || null)
    refresh()
  }

  async function updateGuestAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const name = field(formData, 'name')
    if (!name) return { error: 'Guest name is required.' }
    await updateGuest(field(formData, 'guestId'), { name, tableId: field(formData, 'tableId') || null })
    refresh()
  }

  async function deleteGuestAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await deleteGuest(field(formData, 'guestId'))
    refresh()
  }

  async function addTableAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const label = field(formData, 'label')
    if (!label) return { error: 'Table label is required.' }
    await createTable(eventId, label)
    refresh()
  }

  async function renameTableAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const label = field(formData, 'label')
    if (!label) return { error: 'Table label is required.' }
    await renameTable(eventId, field(formData, 'tableId'), label)
    refresh()
  }

  async function uploadFloorplanAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const file = checkImage(formData.get('file'), 'floorplan', MAX_FLOORPLAN_BYTES)
    if (typeof file === 'string') return { error: file }
    // userId is already verified by requireDjOwnedEvent; no second auth round trip.
    const url = await uploadFloorplan(file, userId)
    await updateTableFloorplanUrl(field(formData, 'tableId'), url)
    refresh()
  }

  async function deleteTableAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await deleteTable(eventId, field(formData, 'tableId'))
    refresh()
  }

  // Read when a table's editor opens, so the delete confirmation can name it (S14).
  async function tableTriviaAnswersAction(tableId: string): Promise<number> {
    'use server'
    await requireDjOwnedEvent(eventId)
    return countVotesForTable(tableId)
  }

  return (
    <main>
      {/* useSearchParams (open row, S7) needs a boundary under cacheComponents. */}
      <Suspense>
        <GuestsWorkspace
          seating={<SeatingCard published={seatingPublished} action={setSeatingPublishedAction} />}
          tables={tables}
          guests={guests}
          actions={{
            addGuest: addGuestAction,
            updateGuest: updateGuestAction,
            deleteGuest: deleteGuestAction,
            addTable: addTableAction,
            renameTable: renameTableAction,
            uploadFloorplan: uploadFloorplanAction,
            deleteTable: deleteTableAction,
            tableTriviaAnswers: tableTriviaAnswersAction,
          }}
        />
      </Suspense>
    </main>
  )
}
