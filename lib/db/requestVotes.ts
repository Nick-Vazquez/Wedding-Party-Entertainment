import { createClient } from '@/lib/supabase/serverClient'

export async function addVote(requestId: string, tableId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('request_votes').upsert(
    { request_id: requestId, table_id: tableId },
    { onConflict: 'request_id,table_id', ignoreDuplicates: true }
  )
  if (error) throw error
}

export async function listVotesForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('request_votes')
    .select('request_id, table_id, song_requests!inner(event_id)')
    .eq('song_requests.event_id', eventId)
  if (error) throw error
  return data.map((v: any) => ({ requestId: v.request_id, tableId: v.table_id }))
}
