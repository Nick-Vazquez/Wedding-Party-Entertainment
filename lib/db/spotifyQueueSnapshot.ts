import { createClient } from '@/lib/supabase/serverClient'

export async function saveSnapshot(eventId: string, snapshot: { nowPlaying: unknown; queue: unknown }) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('spotify_queue_snapshot')
    .upsert({ event_id: eventId, now_playing: snapshot.nowPlaying, queue: snapshot.queue, fetched_at: new Date().toISOString() })
  if (error) throw error
}
