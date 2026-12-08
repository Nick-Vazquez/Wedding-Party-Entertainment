import { z } from 'zod'
import { getEventById } from '@/lib/db/events'
import { createClient } from '@/lib/supabase/serverClient'

// Shared auth gate for DJ API routes: 401 when signed out, 404 when the event isn't theirs.
export const isUuid = (v: string) => z.string().uuid().safeParse(v).success

export async function authorizeDjEvent(eventId: string) {
  if (!isUuid(eventId)) {
    return { response: Response.json({ error: 'NOT_FOUND' }, { status: 404 }) } as const
  }
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) {
    return { response: Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 }) } as const
  }
  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) {
    return { response: Response.json({ error: 'NOT_FOUND' }, { status: 404 }) } as const
  }
  return { supabase, event } as const
}
