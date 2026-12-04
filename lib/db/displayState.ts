import { createClient } from '@/lib/supabase/serverClient'
import type { NowPlayingSourceName, PickableScene } from '@/lib/domain/display'
import type { Track } from '@/lib/domain/musicCatalog'

export type DisplayState = {
  scene: PickableScene | null
  announcement: string | null
  announcementUntil: string | null
  nowPlaying: unknown
  source: NowPlayingSourceName
}

export async function getDisplayState(eventId: string): Promise<DisplayState> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('display_state')
    .select('scene, announcement, announcement_until, now_playing, now_playing_source')
    .eq('event_id', eventId)
    .maybeSingle()
  if (error) throw error
  return {
    scene: data?.scene ?? null,
    announcement: data?.announcement ?? null,
    announcementUntil: data?.announcement_until ?? null,
    nowPlaying: data?.now_playing ?? null,
    source: data?.now_playing_source ?? 'manual',
  }
}

// Only the columns passed are written.
export async function saveDisplayState(
  eventId: string,
  changes: {
    scene?: PickableScene | null
    announcement?: string | null
    announcement_until?: string | null
    now_playing?: { track: Track; requesterName: string | null } | null
    now_playing_source?: NowPlayingSourceName
  }
): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('display_state')
    .upsert({ event_id: eventId, ...changes, updated_at: new Date().toISOString() })
  if (error) throw error
}
