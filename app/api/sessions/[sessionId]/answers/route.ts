import { listVotesForSession } from '@/lib/db/answerVotes'
import { computeTableAnswers } from '@/lib/domain/tableAnswers'

export async function GET(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  const answers = computeTableAnswers(await listVotesForSession(sessionId))
  return Response.json({ answers })
}
