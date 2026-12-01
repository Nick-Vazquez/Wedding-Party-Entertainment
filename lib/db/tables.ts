import { createClient } from '@/lib/supabase/serverClient'

export async function createTable(eventId: string, label: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('tables')
    .insert({ event_id: eventId, label })
    .select('id')
    .single()

  if (error) throw error
  return { id: data.id }
}

export async function listTablesForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('tables')
    .select('id, label')
    .eq('event_id', eventId)
    .order('label')

  if (error) throw error
  return data
}
