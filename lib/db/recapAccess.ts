import { createClient } from '@/lib/supabase/serverClient'
import { generateRecapPassword, generateRecapSlug } from '@/lib/domain/recapAccess'

// Owner only (RLS).
export async function getRecapAccess(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('event_recap_access')
    .select('slug, password')
    .eq('event_id', eventId)
    .maybeSingle()
  if (error) throw error
  return data as { slug: string; password: string } | null
}

// Keeps an existing URL and password, so toggling privacy doesn't change them.
export async function ensureRecapAccess(eventId: string) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('event_recap_access')
    .upsert(
      { event_id: eventId, slug: generateRecapSlug(), password: generateRecapPassword() },
      { onConflict: 'event_id', ignoreDuplicates: true }
    )
  if (error) throw error
}

export async function setRecapPassword(eventId: string, password: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('event_recap_access').update({ password }).eq('event_id', eventId)
  if (error) throw error
}

export async function findRecapEvent(slug: string): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('find_recap_event', { p_slug: slug })
  if (error) throw error
  return data
}

// The pass to store on the device, or null for a wrong password.
export async function unlockRecap(slug: string, password: string): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('unlock_recap', { p_slug: slug, p_password: password })
  if (error) throw error
  return data
}

export async function checkRecapPass(slug: string, pass: string): Promise<boolean> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('check_recap_pass', { p_slug: slug, p_pass: pass })
  if (error) throw error
  return data === true
}
