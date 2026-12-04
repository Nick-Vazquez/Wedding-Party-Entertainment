import { addVote } from '@/lib/db/requestVotes'
import { getEventPhaseFields } from '@/lib/db/eventPhaseFields'
import { getPendingRequestEventId } from '@/lib/db/songRequests'
import { currentPhase } from '@/lib/guestPhase'
import { isUuid } from '@/lib/domain/uuid'

// Separate from POST /api/requests so an upvote can never claim a request.
export async function POST(request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params
  const { voterId } = await request.json()

  if (!isUuid(requestId) || !isUuid(voterId)) {
    return Response.json({ error: 'invalid request' }, { status: 400 })
  }
  const eventId = await getPendingRequestEventId(requestId)
  const event = eventId ? await getEventPhaseFields(eventId) : null
  if (!event) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  if (currentPhase(event).phase === 'ended') return Response.json({ error: 'EVENT_ENDED' }, { status: 409 })

  await addVote(requestId, voterId)
  return Response.json({ ok: true })
}
