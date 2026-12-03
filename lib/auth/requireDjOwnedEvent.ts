import { getEventById } from '@/lib/db/events'
import { createClient } from '@/lib/supabase/serverClient'
import { redirect } from 'next/navigation'

export async function requireDjOwnedEvent(eventId: string) {
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) redirect('/dj')

  return { event, userId: userData.user.id, supabase }
}
