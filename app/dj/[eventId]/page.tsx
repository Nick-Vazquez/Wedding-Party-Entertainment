import { createTable, listTablesForEvent } from '@/lib/db/tables'
import { createQuestion, listQuestionsForEvent } from '@/lib/db/questions'
import { getEventById } from '@/lib/db/events'
import { setSpotifyQueuePublic } from '@/lib/db/eventsSpotifySettings'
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
      <ul>{tables.map((t) => <li key={t.id}>{t.label}</li>)}</ul>
      <form action={addTableAction}>
        <input name="label" placeholder="Table label" required />
        <button type="submit">Add table</button>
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
