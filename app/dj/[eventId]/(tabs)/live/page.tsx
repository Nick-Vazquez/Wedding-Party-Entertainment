import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getDisplayState } from '@/lib/db/displayState'
import { hasSpotifyConnection } from '@/lib/db/djSpotifyTokens'
import { loadRankedRequests } from '@/lib/db/rankedRequests'
import LivePanel from './LivePanel'

export const instant = false

export default async function LivePage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { event, userId, supabase } = await requireDjOwnedEvent(eventId)

  return (
    <LivePanel
      eventId={eventId}
      djUserId={userId}
      joinCode={event.joinCode}
      initialState={await getDisplayState(eventId)}
      initialRequests={(await loadRankedRequests(supabase, eventId, ['pending', 'accepted'])).requests}
      spotifyConnected={await hasSpotifyConnection(userId)}
    />
  )
}
