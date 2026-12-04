import { getEventPhaseFields } from '@/lib/db/eventPhaseFields'
import { getGuestByIdForEvent } from '@/lib/db/guests'
import { currentPhase } from '@/lib/guestPhase'
import { submitOrVoteRequest } from '@/lib/db/songRequests'
import { isTrack } from '@/lib/domain/musicCatalog'
import { parseRequesterInput, type Requester, type RequesterInput } from '@/lib/domain/requester'
import { isUuid } from '@/lib/domain/uuid'

// A guest ID only counts if it belongs to this event, and the name comes from the
// record. A stale one (guest since removed) leaves the request anonymous.
async function resolveRequester(eventId: string, input: RequesterInput | null): Promise<Requester | null> {
  if (!input) return null
  if ('name' in input) return { guestId: null, name: input.name }
  const guest = await getGuestByIdForEvent(input.guestId, eventId)
  return guest ? { guestId: guest.id, name: guest.name } : null
}

export async function POST(request: Request) {
  const { eventId, voterId, requester, track } = await request.json()

  // Minor: validate shape before it reaches the DB layer, matching the pattern in
  // app/api/answers/route.ts. Not full validation — this is the same class of
  // input-tampering the spec excludes.
  if (!isUuid(eventId) || !isUuid(voterId) || !isTrack(track)) {
    return Response.json({ error: 'invalid request' }, { status: 400 })
  }

  const event = await getEventPhaseFields(eventId)
  if (!event) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })

  const { phase } = currentPhase(event)
  if (phase === 'ended') return Response.json({ error: 'EVENT_ENDED' }, { status: 409 })

  await submitOrVoteRequest(
    eventId,
    voterId,
    track,
    await resolveRequester(eventId, parseRequesterInput(requester)),
    phase === 'pre-event'
  )
  return Response.json({ ok: true })
}
