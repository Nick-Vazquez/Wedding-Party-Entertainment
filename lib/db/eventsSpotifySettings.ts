import { createClient } from '@/lib/supabase/serverClient'

export async function setSpotifyQueuePublic(eventId: string, isPublic: boolean) {
  const supabase = await createClient()
  const { error } = await supabase.from('events').update({ spotify_queue_public: isPublic }).eq('id', eventId)
  if (error) throw error
}
