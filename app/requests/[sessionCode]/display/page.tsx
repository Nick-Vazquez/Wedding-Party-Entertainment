import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { listPendingRequestsForEvent } from '@/lib/db/songRequests'
import { listVotesForEvent } from '@/lib/db/requestVotes'
import { rankRequests } from '@/lib/domain/requestRanking'
import DisplayClient from './DisplayClient'

export default async function RequestsDisplayPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return <main><p>Session not found.</p></main>
  }

  const requests = await listPendingRequestsForEvent(event.id)
  const votes = await listVotesForEvent(event.id)
  const ranked = rankRequests(requests, votes)

  const rankedRequests = ranked
    .map((r) => {
      const request = requests.find((req) => req.id === r.requestId)
      if (!request) return null
      return { ...request, voteCount: r.voteCount, rank: r.rank }
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => a.rank - b.rank)

  return (
    <DisplayClient
      eventId={event.id}
      initialRequests={rankedRequests}
      initialSpotifyQueuePublic={event.spotifyQueuePublic}
    />
  )
}
