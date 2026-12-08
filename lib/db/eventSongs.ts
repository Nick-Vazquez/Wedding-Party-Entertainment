import type { SupabaseClient } from '@supabase/supabase-js'
import { parseEventSongRows, type EventSong, type SongListKey } from '@/lib/domain/songLists'
import type { SongRef } from '@/lib/domain/songRef'

// Takes the client so server routes and the browser queue share one query.
export async function listEventSongs(
  supabase: SupabaseClient,
  eventId: string,
  list?: SongListKey
): Promise<EventSong[]> {
  let q = supabase
    .from('event_songs')
    .select('id, list, song, note, source, position')
    .eq('event_id', eventId)
    .order('position')
  if (list) q = q.eq('list', list)
  const { data, error } = await q
  if (error) throw error
  return parseEventSongRows(data ?? [])
}

export async function addEventSong(
  supabase: SupabaseClient,
  eventId: string,
  list: SongListKey,
  song: SongRef,
  note: string | null,
  source: 'dj' | 'client'
): Promise<{ id: string } | { error: 'DUPLICATE' }> {
  const { data: last, error: posError } = await supabase
    .from('event_songs')
    .select('position')
    .eq('event_id', eventId)
    .eq('list', list)
    .order('position', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (posError) throw posError

  const { data, error } = await supabase
    .from('event_songs')
    .insert({
      event_id: eventId,
      list,
      song,
      isrc: song.isrc,
      note,
      source,
      position: last ? last.position + 1 : 0,
    })
    .select('id')
    .single()
  if (error) {
    if (error.code === '23505') return { error: 'DUPLICATE' }
    throw error
  }
  return { id: data.id }
}

export async function removeEventSong(
  supabase: SupabaseClient,
  eventId: string,
  id: string
): Promise<void> {
  const { error } = await supabase.from('event_songs').delete().eq('id', id).eq('event_id', eventId)
  if (error) throw error
}

export async function updateEventSongNote(
  supabase: SupabaseClient,
  eventId: string,
  id: string,
  note: string | null
): Promise<void> {
  const { error } = await supabase
    .from('event_songs')
    .update({ note })
    .eq('id', id)
    .eq('event_id', eventId)
  if (error) throw error
}

export async function reorderEventSongs(
  supabase: SupabaseClient,
  eventId: string,
  list: SongListKey,
  ids: string[]
): Promise<void> {
  const { error } = await supabase.rpc('reorder_event_songs', {
    p_event_id: eventId,
    p_list: list,
    p_ids: ids,
  })
  if (error) throw error
}
