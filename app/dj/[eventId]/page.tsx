import { createTable, listTablesForEvent, getTableById, updateTableFloorplanUrl } from '@/lib/db/tables'
import { createQuestion, listQuestionsForEvent } from '@/lib/db/questions'
import { getEventById } from '@/lib/db/events'
import { setSpotifyQueuePublic } from '@/lib/db/eventsSpotifySettings'
import { createGuest, updateGuest, deleteGuest, listGuestsForEvent } from '@/lib/db/guests'
import { uploadFloorplan } from '@/lib/storage/floorplans'
import { createClient } from '@/lib/supabase/serverClient'
import { redirect } from 'next/navigation'

export const instant = false

export default async function EventDetail({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>
  searchParams: Promise<{ saved?: string }>
}) {
  const { eventId } = await params
  const { saved } = await searchParams

  // I6: this page (and the session-control page) previously had no auth check at
  // all, and questions here include correct_choice_index — anyone who learned or
  // guessed an event UUID could render another DJ's authoring page.
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) redirect('/dj')

  const tables = await listTablesForEvent(eventId)
  const questions = await listQuestionsForEvent(eventId)
  const guests = await listGuestsForEvent(eventId)

  const { data: eventSettings } = await supabase
    .from('events')
    .select('spotify_queue_public')
    .eq('id', eventId)
    .single()
  const spotifyQueuePublic = Boolean(eventSettings?.spotify_queue_public)

  async function addTableAction(formData: FormData) {
    'use server'
    await createTable(eventId, String(formData.get('label') ?? ''))
    redirect(`/dj/${eventId}?saved=table`)
  }

  async function addQuestionAction(formData: FormData) {
    'use server'
    const text = String(formData.get('text') ?? '')
    const choices = String(formData.get('choices') ?? '').split(',').map((c) => c.trim())
    const correctChoiceIndex = Number(formData.get('correctChoiceIndex') ?? 0)
    const currentQuestions = await listQuestionsForEvent(eventId)
    await createQuestion(eventId, currentQuestions.length, text, choices, correctChoiceIndex)
    redirect(`/dj/${eventId}?saved=question`)
  }

  async function setSpotifyQueuePublicAction(formData: FormData) {
    'use server'
    await setSpotifyQueuePublic(eventId, formData.get('spotifyQueuePublic') === 'on')
    redirect(`/dj/${eventId}?saved=spotify`)
  }

  async function uploadFloorplanAction(formData: FormData) {
    'use server'
    const tableId = String(formData.get('tableId') ?? '')
    const file = formData.get('file')
    // The `required` attribute on the file input is only enforced client-side;
    // a direct form submission (or a client that skips it) can still land here
    // with no file at all.
    if (!(file instanceof File) || file.size === 0) {
      throw new Error('Please choose a floorplan image to upload.')
    }
    const MAX_FLOORPLAN_BYTES = 8 * 1024 * 1024
    if (file.size > MAX_FLOORPLAN_BYTES) {
      throw new Error('Floorplan image is too large (max 8MB).')
    }
    // userData.user is already verified non-null above (redirect otherwise);
    // reuse it instead of a second auth.getUser() round trip.
    const url = await uploadFloorplan(file, userData.user!.id)
    await updateTableFloorplanUrl(tableId, url)
    redirect(`/dj/${eventId}`)
  }

  async function addGuestAction(formData: FormData) {
    'use server'
    const name = String(formData.get('name') ?? '')
    const tableId = String(formData.get('tableId') ?? '') || null
    await createGuest(eventId, name, tableId)
    redirect(`/dj/${eventId}`)
  }

  async function updateGuestAction(formData: FormData) {
    'use server'
    const guestId = String(formData.get('guestId') ?? '')
    const name = String(formData.get('name') ?? '')
    const tableId = String(formData.get('tableId') ?? '') || null
    await updateGuest(guestId, { name, tableId })
    redirect(`/dj/${eventId}`)
  }

  async function deleteGuestAction(formData: FormData) {
    'use server'
    await deleteGuest(String(formData.get('guestId') ?? ''))
    redirect(`/dj/${eventId}`)
  }

  return (
    <main>
      <h1>Spotify queue</h1>
      {saved === 'spotify' && <p role="status">Saved.</p>}
      <form action={setSpotifyQueuePublicAction}>
        <label>
          <input type="checkbox" name="spotifyQueuePublic" defaultChecked={spotifyQueuePublic} />
          Show live Spotify queue on public display
        </label>
        <button type="submit">Save</button>
      </form>

      <h1>Tables</h1>
      {saved === 'table' && <p role="status">Table added.</p>}
      <ul>
        {tables.map((t) => (
          <li key={t.id}>
            {t.label} —{' '}
            {t.floorplanUrl ? <img src={t.floorplanUrl} alt={`${t.label} floorplan`} width={120} /> : 'no map yet'}
            <form action={uploadFloorplanAction}>
              <input type="hidden" name="tableId" value={t.id} />
              <input type="file" name="file" accept="image/*" required />
              <button type="submit">Upload floorplan</button>
            </form>
          </li>
        ))}
      </ul>
      <form action={addTableAction}>
        <input name="label" placeholder="Table label" required />
        <button type="submit">Add table</button>
      </form>

      <h1>Guests</h1>
      <ul>
        {guests.map((g) => (
          <li key={g.id}>
            <form action={updateGuestAction}>
              <input type="hidden" name="guestId" value={g.id} />
              <input name="name" defaultValue={g.name} required />
              <select name="tableId" defaultValue={g.tableId ?? ''}>
                <option value="">Unassigned</option>
                {tables.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              <button type="submit">Save</button>
            </form>
            <form action={deleteGuestAction}>
              <input type="hidden" name="guestId" value={g.id} />
              <button type="submit">Remove</button>
            </form>
          </li>
        ))}
      </ul>
      <form action={addGuestAction}>
        <input name="name" placeholder="Guest name" required />
        <select name="tableId" defaultValue="">
          <option value="">Unassigned</option>
          {tables.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <button type="submit">Add guest</button>
      </form>

      <h1>Questions</h1>
      {saved === 'question' && <p role="status">Question added.</p>}
      <ol>{questions.map((q) => <li key={q.id}>{q.text}</li>)}</ol>
      <form action={addQuestionAction}>
        <input name="text" placeholder="Question text" required />
        <input name="choices" placeholder="Comma-separated choices" required />
        <input name="correctChoiceIndex" type="number" min="0" required />
        <button type="submit">Add question</button>
      </form>

      <a href={`/dj/${eventId}/session`}>Start session</a>
      <a href={`/dj/${eventId}/requests`}>Song requests</a>
    </main>
  )
}
