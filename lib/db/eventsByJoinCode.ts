import { createClient } from '@/lib/supabase/serverClient'
import type { AppKey } from '@/lib/db/eventApps'

export async function getEventByJoinCode(joinCode: string) {
  const supabase = await createClient()
  // I7: join codes are generated uppercase-only; normalize guest input so a code
  // typed in lowercase (easy on a phone keyboard) still resolves.
  const { data, error } = await supabase
    .from('events')
    .select('id, name, logo_url, dj_user_id, spotify_queue_public, enabled_apps')
    .eq('join_code', joinCode.toUpperCase())
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return {
    id: data.id,
    name: data.name as string,
    logoUrl: data.logo_url as string | null,
    djUserId: data.dj_user_id,
    spotifyQueuePublic: data.spotify_queue_public,
    enabledApps: data.enabled_apps as AppKey[],
  }
}
