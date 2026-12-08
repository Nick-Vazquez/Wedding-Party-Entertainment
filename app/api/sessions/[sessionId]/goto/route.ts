import { SessionActionError, goToQuestionInDb } from '@/lib/db/sessions'
import { isUuid } from '@/lib/domain/uuid'

// Previous, Skip and the question list (D2). Lands `revealed` on an already revealed
// question, `running` otherwise. The question is checked against the session's own
// event server-side (I5).
export async function POST(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  const body = await request.json().catch(() => null)
  const questionId = body?.questionId
  if (!isUuid(sessionId) || !isUuid(questionId)) {
    return Response.json({ ok: false, error: 'invalid request' }, { status: 400 })
  }
  try {
    const session = await goToQuestionInDb(sessionId, questionId)
    return Response.json({ ok: true, session })
  } catch (error) {
    const status = error instanceof SessionActionError ? error.status : 500
    return Response.json({ ok: false, error: error instanceof Error ? error.message : 'Unknown error' }, { status })
  }
}
