import { createClient } from '@/lib/supabase/serverClient'
import type { DjProfile } from '@/lib/domain/djProfile'

export async function getDjProfile(djUserId: string): Promise<DjProfile | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('dj_profiles')
    .select('business_name, logo_url, booking_url, instagram_handle')
    .eq('dj_user_id', djUserId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return {
    businessName: data.business_name,
    logoUrl: data.logo_url,
    bookingUrl: data.booking_url,
    instagramHandle: data.instagram_handle,
  }
}

// Only the columns passed are written.
export async function saveDjProfile(djUserId: string, changes: Partial<DjProfile>): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('dj_profiles').upsert({
    dj_user_id: djUserId,
    business_name: changes.businessName,
    logo_url: changes.logoUrl,
    booking_url: changes.bookingUrl,
    instagram_handle: changes.instagramHandle,
  })
  if (error) throw error
}
