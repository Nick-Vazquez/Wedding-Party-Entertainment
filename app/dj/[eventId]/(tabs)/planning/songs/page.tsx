import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { listEventSongs } from '@/lib/db/eventSongs'
import { SongsSection } from '../SongsSection'

export const instant = false

export default async function SongsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { supabase } = await requireDjOwnedEvent(eventId)
  const songs = await listEventSongs(supabase, eventId)
  const revision = songs.map((s) => `${s.id}:${s.list}:${s.position}:${s.note ?? ''}`).join('|')

  // Keyed on server state so a router.refresh() remounts with fresh props.
  return <SongsSection key={revision} eventId={eventId} initialSongs={songs} />
}
