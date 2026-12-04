import { createClient } from '@/lib/supabase/serverClient'
import { getDjProfile } from './djProfiles'
import { buildEventConfig, type EventConfig } from '@/lib/domain/eventConfig'

export async function getEventByJoinCode(joinCode: string): Promise<EventConfig | null> {
  const supabase = await createClient()
  // I7: join codes are generated uppercase-only; normalize guest input so a code
  // typed in lowercase (easy on a phone keyboard) still resolves.
  const { data, error } = await supabase
    .from('events')
    .select('id, name, logo_url, dj_user_id, spotify_queue_public, enabled_apps, subtitle, starts_at, timezone, branding')
    .eq('join_code', joinCode.toUpperCase())
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return buildEventConfig(data, await getDjProfile(data.dj_user_id))
}
