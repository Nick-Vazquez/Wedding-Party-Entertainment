import type { SupabaseClient } from '@supabase/supabase-js'
import { parseRunOfShowRows, type RunOfShowItem } from '@/lib/domain/runOfShow'
import { parsePlanning, type Planning } from '@/lib/domain/planning'
import { InvalidInputError, itemPatchSchema, parsePlanningPatch, toRow, type ItemPatch } from '@/lib/domain/runOfShowInput'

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
  patch: ItemPatch
): Promise<RunOfShowItem | null> {
  const parsed = itemPatchSchema.safeParse(patch)
  if (!parsed.success) throw new InvalidInputError('Invalid run of show item patch')
  const row = toRow(parsed.data)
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
  if (data.length === 0) return false
  // A deleted row can't carry a newer updated_at, so the sheet's "Last updated" is bumped here.
  const { error: touchError } = await supabase.rpc('touch_event_planning', { p_event_id: eventId })
  if (touchError) throw touchError
  return true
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
  const { data, error } = await supabase.from('event_planning').select('planning').eq('event_id', eventId).maybeSingle()
  if (error) throw error
  return parsePlanning(data?.planning)
}

export async function getPlanningUpdatedAt(supabase: SupabaseClient, eventId: string): Promise<string | null> {
  const { data, error } = await supabase.from('event_planning').select('updated_at').eq('event_id', eventId).maybeSingle()
  if (error) throw error
  return data?.updated_at ?? null
}

// Strictly validated, then merged top-level in SQL (atomic; the last writer wins per key sent).
export async function updatePlanning(supabase: SupabaseClient, eventId: string, patch: unknown): Promise<Planning> {
  const parsed = parsePlanningPatch(patch)
  if (!parsed.ok) throw new InvalidInputError('Invalid planning patch')
  const { data, error } = await supabase.rpc('merge_event_planning', { p_event_id: eventId, p_patch: parsed.patch })
  if (error) throw error
  return parsePlanning(data)
}
