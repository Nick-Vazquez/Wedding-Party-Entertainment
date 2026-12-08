import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getDisplayState } from '@/lib/db/displayState'
import { hasSpotifyConnection } from '@/lib/db/djSpotifyTokens'
import { loadRankedRequests } from '@/lib/db/rankedRequests'
import { parseBranding } from '@/lib/domain/branding'
import LivePanel from './LivePanel'
import DisplaySettingsCard from './DisplaySettingsCard'
import SpotifyQueueCard from './SpotifyQueueCard'

export const instant = false

export default async function LivePage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { event, userId, supabase } = await requireDjOwnedEvent(eventId)

  const [initialState, ranked, spotifyConnected, { data: settings }] = await Promise.all([
    getDisplayState(eventId),
    loadRankedRequests(supabase, eventId, ['pending', 'accepted']),
    hasSpotifyConnection(userId),
    supabase.from('events').select('spotify_queue_public, branding').eq('id', eventId).single(),
  ])
  const branding = parseBranding(settings?.branding)

  // Controls first; the projector settings sit beside them at xl and below them otherwise.
  return (
    <main className="flex flex-col items-center gap-4 xl:flex-row xl:items-start xl:justify-center">
      <LivePanel
        eventId={eventId}
        djUserId={userId}
        joinCode={event.joinCode}
        initialState={initialState}
        initialRequests={ranked.requests}
        spotifyConnected={spotifyConnected}
      />
      <aside aria-label="Display settings" className="flex w-full max-w-md flex-col gap-4">
        <DisplaySettingsCard eventId={eventId} display={branding} />
        <SpotifyQueueCard eventId={eventId} isPublic={Boolean(settings?.spotify_queue_public)} />
      </aside>
    </main>
  )
}
