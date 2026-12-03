import {
  deleteQuestion,
  listQuestionsForEvent,
  questionBelongsToDj,
  reorderQuestions,
  updateQuestion,
} from '@/lib/db/questions'
import { createClient } from '@/lib/supabase/serverClient'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ eventId: string; questionId: string }> }
) {
  const { eventId, questionId } = await params
  const { text, choices, correctChoiceIndex } = await request.json()

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 })

  if (!(await questionBelongsToDj(questionId, userData.user.id, eventId))) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  await updateQuestion(questionId, { text, choices, correctChoiceIndex })
  return Response.json({ ok: true })
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ eventId: string; questionId: string }> }
) {
  const { eventId, questionId } = await params

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 })

  if (!(await questionBelongsToDj(questionId, userData.user.id, eventId))) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  await deleteQuestion(questionId)

  const remaining = await listQuestionsForEvent(eventId)
  await reorderQuestions(eventId, remaining.map((q) => q.id))

  return Response.json({ ok: true })
}
