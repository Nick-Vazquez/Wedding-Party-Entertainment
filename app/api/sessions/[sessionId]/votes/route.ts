import { listVotesForPhone } from '@/lib/db/answerVotes'
import { isUuid } from '@/lib/domain/uuid'

export async function GET(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  const query = new URL(request.url).searchParams
  const questionId = query.get('questionId')
  const tableId = query.get('tableId')
  const voterId = query.get('voterId')

  // isUuid also keeps these safe to interpolate into the PostgREST filter.
  if (!isUuid(sessionId) || !isUuid(questionId) || !isUuid(tableId) || !isUuid(voterId)) {
    return Response.json({ error: 'invalid request' }, { status: 400 })
  }

  return Response.json({ votes: await listVotesForPhone(sessionId, questionId, tableId, voterId) })
}
