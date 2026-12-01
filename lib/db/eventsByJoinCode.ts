import { createClient } from '@/lib/supabase/serverClient'

export async function getEventByJoinCode(joinCode: string) {
  const supabase = await createClient()
  // I7: join codes are generated uppercase-only; normalize guest input so a code
  // typed in lowercase (easy on a phone keyboard) still resolves.
  const { data, error } = await supabase
    .from('events')
    .select('id, dj_user_id, spotify_queue_public')
    .eq('join_code', joinCode.toUpperCase())
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return { id: data.id, djUserId: data.dj_user_id, spotifyQueuePublic: data.spotify_queue_public }
}
