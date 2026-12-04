import { createClient } from '@/lib/supabase/serverClient'

import type { AppKey } from '@/lib/domain/apps'

export type { AppKey }

export async function getEnabledApps(eventId: string): Promise<AppKey[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('events').select('enabled_apps').eq('id', eventId).single()
  if (error) throw error

  return (data.enabled_apps ?? []) as AppKey[]
}

export async function setEnabledApps(eventId: string, apps: AppKey[]): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('events').update({ enabled_apps: apps }).eq('id', eventId)
  if (error) throw error
}
