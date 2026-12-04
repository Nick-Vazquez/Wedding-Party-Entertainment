import { createClient } from '@/lib/supabase/serverClient'
import { getDjProfile } from './djProfiles'
import { findJoinCodeOwner } from './joinCodes'
import { buildEventConfig, type EventConfig } from '@/lib/domain/eventConfig'
import { normalizeJoinCode } from '@/lib/domain/joinCode'

// Resolves the current code or any earlier one.
export async function getEventByJoinCode(joinCode: string): Promise<EventConfig | null> {
  // I7: join codes are stored uppercase-only; normalize guest input so a code
  // typed in lowercase (easy on a phone keyboard) still resolves.
  const eventId = await findJoinCodeOwner(normalizeJoinCode(joinCode))
  if (!eventId) return null

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select(
      'id, name, join_code, logo_url, dj_user_id, spotify_queue_public, enabled_apps, subtitle, starts_at, timezone, ended_at, reopened, branding, event_join_codes(code)'
    )
    .eq('id', eventId)
    .order('created_at', { referencedTable: 'event_join_codes' })
    .limit(1, { referencedTable: 'event_join_codes' })
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return buildEventConfig(data, await getDjProfile(data.dj_user_id))
}
