import { createClient } from '@/lib/supabase/serverClient'

export async function setSpotifyQueuePublic(eventId: string, isPublic: boolean) {
  const supabase = await createClient()
  const { error } = await supabase.from('events').update({ spotify_queue_public: isPublic }).eq('id', eventId)
  if (error) throw error

  // Turning sharing off should leave nothing behind to show: RLS now hides the row,
  // but dropping it means a later toggle-on has genuinely nothing to display until a
  // fresh poll lands, rather than resurfacing a stale queue from hours ago.
  if (!isPublic) {
    const { error: deleteError } = await supabase
      .from('spotify_queue_snapshot')
      .delete()
      .eq('event_id', eventId)
    if (deleteError) throw deleteError
  }
}
