import { createClient } from '@/lib/supabase/serverClient'
import { joinCodeStatus, normalizeJoinCode, type JoinCodeStatus } from '@/lib/domain/joinCode'

// Oldest first.
export async function listJoinCodes(eventId: string): Promise<string[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('event_join_codes')
    .select('code')
    .eq('event_id', eventId)
    .order('created_at')
  if (error) throw error
  return data.map((row) => row.code as string)
}

export async function findJoinCodeOwner(code: string): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('event_join_codes').select('event_id').eq('code', code).maybeSingle()
  if (error) throw error
  return data?.event_id ?? null
}

export async function checkJoinCode(
  event: { id: string; joinCode: string },
  input: string
): Promise<{ code: string; status: JoinCodeStatus }> {
  const code = normalizeJoinCode(input)
  const [codes, ownerId] = await Promise.all([listJoinCodes(event.id), findJoinCodeOwner(code)])
  return { code, status: joinCodeStatus(code, { eventId: event.id, currentCode: event.joinCode, codes, ownerId }) }
}

// The database settles races: another event may claim the code after the check.
export async function setJoinCode(event: { id: string; joinCode: string }, input: string): Promise<JoinCodeStatus> {
  const { code, status } = await checkJoinCode(event, input)
  if (status !== 'available' && status !== 'own') return status

  const supabase = await createClient()
  const { error } = await supabase.from('events').update({ join_code: code }).eq('id', event.id)
  if (error?.code === '23505') return 'taken'
  if (error?.message === 'JOIN_CODE_LIMIT') return 'limit'
  if (error) throw error
  return status
}
