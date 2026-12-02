import { createClient } from '@/lib/supabase/serverClient'
import { createEvent, listEventsForDj } from '@/lib/db/events'
import { redirect } from 'next/navigation'

export const instant = false

async function createEventAction(formData: FormData) {
  'use server'
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const name = String(formData.get('name') ?? '')
  await createEvent(name, userData.user.id)
  redirect('/dj?created=1')
}

const spotifyErrorReasons: Record<string, string> = {
  missing_params: 'Spotify did not return an authorization code. Try connecting again.',
  exchange_failed: "Spotify rejected the connection request. Try again, or reconnect if it keeps failing.",
}

export default async function DjDashboard({
  searchParams,
}: {
  searchParams: Promise<{ spotify?: string; reason?: string; created?: string }>
}) {
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const events = await listEventsForDj(userData.user.id)
  // The OAuth callback's only feedback channel is /dj?spotify=connected|error.
  const { spotify, reason, created } = await searchParams

  return (
    <main>
      <h1>Spotify</h1>
      {spotify === 'connected' && <p role="status">Spotify connected.</p>}
      {spotify === 'error' && (
        <p role="alert">
          {spotifyErrorReasons[reason ?? ''] ?? "Couldn't connect Spotify. Try again."}
        </p>
      )}
      <p><a href="/dj/spotify/connect">Connect Spotify</a></p>

      <h1>Your events</h1>
      {created === '1' && <p role="status">Event created.</p>}
      <form action={createEventAction}>
        <input name="name" placeholder="Event name" required />
        <button type="submit">Create event</button>
      </form>
      <ul>
        {events.map((e) => (
          <li key={e.id}>
            <a href={`/dj/${e.id}`}>{e.name}</a> — code {e.joinCode}
          </li>
        ))}
      </ul>
    </main>
  )
}
