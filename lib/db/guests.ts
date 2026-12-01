import { createClient } from '@/lib/supabase/serverClient'
import { buildSearchParams } from '@/lib/domain/fuzzySearch'

export async function createGuest(eventId: string, name: string, tableId: string | null) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('guests')
    .insert({ event_id: eventId, name, table_id: tableId })
    .select('id')
    .single()

  if (error) throw error
  return { id: data.id }
}

export async function updateGuest(guestId: string, patch: { name: string; tableId: string | null }) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('guests')
    .update({ name: patch.name, table_id: patch.tableId })
    .eq('id', guestId)
  if (error) throw error
}

export async function deleteGuest(guestId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('guests').delete().eq('id', guestId)
  if (error) throw error
}

export async function listGuestsForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('guests')
    .select('id, name, table_id')
    .eq('event_id', eventId)
    .order('name')

  if (error) throw error
  return data.map((g) => ({ id: g.id, name: g.name, tableId: g.table_id as string | null }))
}

export type GuestMatch = { id: string; name: string; tableId: string | null; tableLabel: string | null; similarity: number }

// C-style: both reads below call security-definer RPC functions (migration
// 0004), never `.from('guests').select()` directly — see Global Constraints.
export async function searchGuests(params: NonNullable<ReturnType<typeof buildSearchParams>>): Promise<GuestMatch[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('search_guests', {
    p_event_id: params.eventId,
    p_query: params.query,
    p_threshold: params.threshold,
    p_limit: params.limit,
  })

  if (error) throw error
  return (data ?? []).map((row: { id: string; name: string; table_id: string | null; table_label: string | null; similarity: number }) => ({
    id: row.id,
    name: row.name,
    tableId: row.table_id,
    tableLabel: row.table_label,
    similarity: row.similarity,
  }))
}

export async function getGuestByIdForEvent(guestId: string, eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_guest_by_id', {
    p_guest_id: guestId,
    p_event_id: eventId,
  })

  if (error) throw error
  const row = data?.[0]
  if (!row) return null
  return { id: row.id, name: row.name, tableId: row.table_id as string | null }
}
