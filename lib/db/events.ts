import { createClient } from '@/lib/supabase/serverClient'
import { generateJoinCode } from '@/lib/domain/joinCode'
import type { Branding } from '@/lib/domain/branding'

export async function createEvent(name: string, djUserId: string) {
  const supabase = await createClient()

  // A generated code can collide with any code an event holds or held; draw again.
  for (let attempt = 1; ; attempt++) {
    const { data, error } = await supabase
      .from('events')
      .insert({ name, dj_user_id: djUserId, join_code: generateJoinCode() })
      .select('id, join_code')
      .single()

    if (!error) return { id: data.id, joinCode: data.join_code }
    if (error.code !== '23505' || attempt === 5) throw error
  }
}

// I6: lets DJ-facing pages verify the authenticated viewer actually owns the event
// before rendering it (not just "is logged in as some DJ").
export async function getEventById(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select('id, name, join_code, dj_user_id, logo_url, qr_logo_url, subtitle, starts_at, timezone, ended_at, reopened')
    .eq('id', eventId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return {
    id: data.id,
    name: data.name,
    joinCode: data.join_code,
    djUserId: data.dj_user_id,
    logoUrl: data.logo_url as string | null,
    qrLogoUrl: data.qr_logo_url as string | null,
    subtitle: data.subtitle as string | null,
    startsAt: data.starts_at as string | null,
    timezone: data.timezone as string | null,
    endedAt: data.ended_at as string | null,
    reopened: data.reopened as boolean,
  }
}

export async function updateEventLogoUrl(eventId: string, logoUrl: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('events').update({ logo_url: logoUrl }).eq('id', eventId)
  if (error) throw error
}

export async function updateEventQrLogoUrl(eventId: string, qrLogoUrl: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('events').update({ qr_logo_url: qrLogoUrl }).eq('id', eventId)
  if (error) throw error
}

export async function updateEventDetails(
  eventId: string,
  details: { name: string; subtitle: string | null; startsAt: string | null; timezone: string | null }
): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('events')
    .update({
      name: details.name,
      subtitle: details.subtitle,
      starts_at: details.startsAt,
      timezone: details.timezone,
    })
    .eq('id', eventId)
  if (error) throw error
}

export async function endEvent(eventId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('events').update({ ended_at: new Date().toISOString() }).eq('id', eventId)
  if (error) throw error
}

export async function reopenEvent(eventId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('events').update({ ended_at: null, reopened: true }).eq('id', eventId)
  if (error) throw error
}

// Merges into the stored object so one form can't wipe another's branding fields.
export async function updateEventBranding(eventId: string, patch: Partial<Branding>): Promise<void> {
  const supabase = await createClient()
  const { data, error: readError } = await supabase.from('events').select('branding').eq('id', eventId).single()
  if (readError) throw readError
  const { error } = await supabase
    .from('events')
    .update({ branding: { ...(data.branding as object), ...patch } })
    .eq('id', eventId)
  if (error) throw error
}

export async function listEventsForDj(djUserId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select('id, name, join_code')
    .eq('dj_user_id', djUserId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data.map((e) => ({ id: e.id, name: e.name, joinCode: e.join_code }))
}
