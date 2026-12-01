import { getCorrectChoiceIndex } from '@/lib/db/questions'
import { isQuestionCurrentlyRevealed } from '@/lib/db/sessions'

export async function GET(_request: Request, { params }: { params: Promise<{ questionId: string }> }) {
  const { questionId } = await params

  // This route is unauthenticated (public display/play pages call it). Never return
  // the answer key unless some session has genuinely revealed this question — question
  // ids themselves are not secret, so id-guessing would otherwise bypass the whole fix.
  const revealed = await isQuestionCurrentlyRevealed(questionId)
  if (!revealed) {
    return Response.json({ error: 'not revealed' }, { status: 403 })
  }

  const correctChoiceIndex = await getCorrectChoiceIndex(questionId)
  return Response.json({ correctChoiceIndex })
}
