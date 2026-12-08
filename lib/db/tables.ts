import { createClient } from '@/lib/supabase/serverClient'
import { naturalCompare } from '@/lib/domain/naturalSort'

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
    .select('id, label, floorplan_url')
    .eq('event_id', eventId)

  if (error) throw error
  // Labels are free text ("2", "Table 10", "Head table"), so sort naturally here, not with SQL's text order.
  return data
    .map((t) => ({ id: t.id, label: t.label, floorplanUrl: t.floorplan_url as string | null }))
    .sort((a, b) => naturalCompare(a.label, b.label))
}

export async function getTableById(tableId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('tables')
    .select('id, label, floorplan_url')
    .eq('id', tableId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return { id: data.id, label: data.label, floorplanUrl: data.floorplan_url as string | null }
}

export async function updateTableFloorplanUrl(tableId: string, url: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('tables').update({ floorplan_url: url }).eq('id', tableId)
  if (error) throw error
}

export async function renameTable(eventId: string, tableId: string, label: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('tables').update({ label }).eq('id', tableId).eq('event_id', eventId)
  if (error) throw error
}

// guests.table_id is `on delete set null` (0007), so seated guests become unassigned.
// answer_votes.table_id is `on delete cascade` (0028): the table's trivia answers go too.
export async function deleteTable(eventId: string, tableId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('tables').delete().eq('id', tableId).eq('event_id', eventId)
  if (error) throw error
}
