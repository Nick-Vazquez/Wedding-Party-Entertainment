import { createClient } from '@/lib/supabase/serverClient'

export async function addVote(requestId: string, voterId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('request_votes').upsert(
    { request_id: requestId, voter_id: voterId },
    { onConflict: 'request_id,voter_id', ignoreDuplicates: true }
  )
  if (error) throw error
}
