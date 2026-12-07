import type { SupabaseClient } from '@supabase/supabase-js'
import { parseRunOfShowRows, type RunOfShowItem } from '@/lib/domain/runOfShow'
import { parsePlanning, type Planning } from '@/lib/domain/planning'
import { mergePlanning, toRow } from '@/lib/domain/runOfShowInput'

type ItemFields = Partial<Omit<RunOfShowItem, 'id' | 'position' | 'updatedAt'>>

const COLUMNS =
  'id, position, title, moment_key, planned_minutes, duration_minutes, pinned, song, song_note, people, script, cue, vendors, vendor_notes, dj_notes, updated_at'

export async function listRunOfShow(supabase: SupabaseClient, eventId: string): Promise<RunOfShowItem[]> {
  const { data, error } = await supabase
    .from('run_of_show_items')
    .select(COLUMNS)
    .eq('event_id', eventId)
    .order('position')
  if (error) throw error
  return parseRunOfShowRows(data ?? [])
}

export type InsertResult = { item: RunOfShowItem } | { error: 'MOMENT_EXISTS' | 'CONFLICT_RETRY' }

// afterPosition: -1 inserts first, null appends; later positions shift up in the same transaction.
export async function insertItem(
  supabase: SupabaseClient,
  eventId: string,
  item: ItemFields & { title: string },
  afterPosition: number | null
): Promise<InsertResult> {
  const { data: id, error } = await supabase.rpc('insert_run_of_show_item', {
    p_event_id: eventId,
    p_after_position: afterPosition,
    p_item: toRow(item),
  })
  if (error) {
    if (error.code === '23505') {
      return { error: error.message.includes('run_of_show_items_event_moment_key') ? 'MOMENT_EXISTS' : 'CONFLICT_RETRY' }
    }
    throw error
  }
  const { data, error: readError } = await supabase
    .from('run_of_show_items')
    .select(COLUMNS)
    .eq('id', id)
    .eq('event_id', eventId)
    .single()
  if (readError) throw readError
  return { item: parseRunOfShowRows([data])[0] }
}

// Returns null when the item isn't in this event; 'MOMENT_EXISTS' is not reachable (momentKey isn't patchable).
export async function updateItem(
  supabase: SupabaseClient,
  eventId: string,
  id: string,
  patch: ItemFields
): Promise<RunOfShowItem | null> {
  const row = toRow(patch)
  if (Object.keys(row).length === 0) {
    const { data, error } = await supabase
      .from('run_of_show_items')
      .select(COLUMNS)
      .eq('id', id)
      .eq('event_id', eventId)
      .maybeSingle()
    if (error) throw error
    return data ? parseRunOfShowRows([data])[0] : null
  }
  const { data, error } = await supabase
    .from('run_of_show_items')
    .update(row)
    .eq('id', id)
    .eq('event_id', eventId)
    .select(COLUMNS)
    .maybeSingle()
  if (error) throw error
  return data ? parseRunOfShowRows([data])[0] : null
}

export async function deleteItem(supabase: SupabaseClient, eventId: string, id: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('run_of_show_items')
    .delete()
    .eq('id', id)
    .eq('event_id', eventId)
    .select('id')
  if (error) throw error
  return data.length > 0
}

export async function reorderItems(supabase: SupabaseClient, eventId: string, ids: string[]): Promise<void> {
  const { error } = await supabase.rpc('reorder_run_of_show', { p_event_id: eventId, p_ids: ids })
  if (error) throw error
}

export async function replaceWithTemplate(
  supabase: SupabaseClient,
  eventId: string,
  items: Omit<RunOfShowItem, 'id' | 'updatedAt'>[]
): Promise<void> {
  const { error } = await supabase.rpc('replace_run_of_show', {
    p_event_id: eventId,
    p_items: items.map((i) => toRow(i)),
  })
  if (error) throw error
}

// One statement, scoped to the event.
export async function applyShift(
  supabase: SupabaseClient,
  eventId: string,
  changes: { id: string; plannedMinutes: number }[]
): Promise<void> {
  if (changes.length === 0) return
  const { error } = await supabase.rpc('apply_run_of_show_shift', {
    p_event_id: eventId,
    p_changes: changes.map((c) => ({ id: c.id, planned_minutes: c.plannedMinutes })),
  })
  if (error) throw error
}

export async function getPlanning(supabase: SupabaseClient, eventId: string): Promise<Planning> {
  const { data, error } = await supabase.from('events').select('planning').eq('id', eventId).single()
  if (error) throw error
  return parsePlanning(data.planning)
}

export async function getPlanningUpdatedAt(supabase: SupabaseClient, eventId: string): Promise<string | null> {
  const { data, error } = await supabase.from('events').select('planning_updated_at').eq('id', eventId).single()
  if (error) throw error
  return data.planning_updated_at ?? null
}

// Read-merge-write; the last concurrent writer wins on the fields it sent.
export async function updatePlanning(
  supabase: SupabaseClient,
  eventId: string,
  patch: Partial<Planning>
): Promise<Planning> {
  const next = mergePlanning(await getPlanning(supabase, eventId), patch)
  const { error } = await supabase.from('events').update({ planning: next, planning_updated_at: new Date().toISOString() }).eq('id', eventId)
  if (error) throw error
  return next
}
