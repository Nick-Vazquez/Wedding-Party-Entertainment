import { createClient } from '@/lib/supabase/serverClient'

export async function getEventByJoinCode(joinCode: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select('id')
    .eq('join_code', joinCode)
    .maybeSingle()

  if (error) throw error
  return data
}
