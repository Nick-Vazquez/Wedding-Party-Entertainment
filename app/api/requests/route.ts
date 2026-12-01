import { submitOrVoteRequest } from '@/lib/db/songRequests'

export async function POST(request: Request) {
  const { eventId, tableId, track } = await request.json()
  await submitOrVoteRequest(eventId, tableId, track)
  return Response.json({ ok: true })
}
