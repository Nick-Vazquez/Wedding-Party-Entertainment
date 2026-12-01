import { createClient } from '@/lib/supabase/serverClient'
import { generateJoinCode } from '@/lib/domain/joinCode'

export async function createEvent(name: string, djUserId: string) {
  const supabase = await createClient()
  const joinCode = generateJoinCode()

  const { data, error } = await supabase
    .from('events')
    .insert({ name, dj_user_id: djUserId, join_code: joinCode })
    .select('id, join_code')
    .single()

  if (error) throw error
  return { id: data.id, joinCode: data.join_code }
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
