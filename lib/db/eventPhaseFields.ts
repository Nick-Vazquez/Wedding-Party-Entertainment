import { createClient } from '@/lib/supabase/serverClient'
import { parseBranding } from '@/lib/domain/branding'

// By event ID, for API routes that don't have the join code.
export async function getEventPhaseFields(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase.from('events').select('starts_at, branding').eq('id', eventId).maybeSingle()
  if (error) throw error
  if (!data) return null
  return { startsAt: data.starts_at as string | null, branding: parseBranding(data.branding) }
}
