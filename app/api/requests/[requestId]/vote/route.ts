import { addVote } from '@/lib/db/requestVotes'
import { isPendingRequest } from '@/lib/db/songRequests'
import { isUuid } from '@/lib/domain/uuid'

// Separate from POST /api/requests so an upvote can never claim a request.
export async function POST(request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params
  const { voterId } = await request.json()

  if (!isUuid(requestId) || !isUuid(voterId)) {
    return Response.json({ error: 'invalid request' }, { status: 400 })
  }
  if (!(await isPendingRequest(requestId))) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })

  await addVote(requestId, voterId)
  return Response.json({ ok: true })
}
