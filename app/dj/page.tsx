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
  redirect('/dj')
}

export default async function DjDashboard() {
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const events = await listEventsForDj(userData.user.id)

  return (
    <main>
      <h1>Your events</h1>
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
