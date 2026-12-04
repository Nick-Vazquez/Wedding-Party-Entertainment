import { castAnswerVote } from '@/lib/db/answerVotes'
import { isUuid } from '@/lib/domain/uuid'

export async function POST(request: Request) {
  const { sessionId, questionId, tableId, voterId, choiceIndex } = await request.json()

  if (
    !isUuid(sessionId) ||
    !isUuid(questionId) ||
    !isUuid(tableId) ||
    !isUuid(voterId) ||
    !Number.isInteger(choiceIndex) ||
    choiceIndex < 0
  ) {
    return Response.json({ error: 'invalid request' }, { status: 400 })
  }

  const accepted = await castAnswerVote({ sessionId, questionId, tableId, voterId, choiceIndex })
  if (!accepted) return Response.json({ error: 'NOT_OPEN' }, { status: 409 })
  return Response.json({ ok: true })
}
