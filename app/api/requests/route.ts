import { submitOrVoteRequest } from '@/lib/db/songRequests'

export async function POST(request: Request) {
  const { eventId, tableId, track } = await request.json()

  // Minor: validate shape before it reaches the DB layer, matching the pattern in
  // app/api/answers/route.ts. Not full validation — this is the same class of
  // input-tampering the spec excludes.
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof tableId !== 'string' ||
    tableId.length === 0 ||
    typeof track !== 'object' ||
    track === null ||
    typeof track.id !== 'string' ||
    typeof track.title !== 'string' ||
    typeof track.artist !== 'string' ||
    (track.albumArtUrl !== null && typeof track.albumArtUrl !== 'string')
  ) {
    return Response.json({ error: 'invalid request' }, { status: 400 })
  }

  await submitOrVoteRequest(eventId, tableId, track)
  return Response.json({ ok: true })
}
