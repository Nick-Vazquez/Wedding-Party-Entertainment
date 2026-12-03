import { getEventById } from '@/lib/db/events'
import { reorderQuestions } from '@/lib/db/questions'
import { createClient } from '@/lib/supabase/serverClient'

export async function PATCH(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { orderedQuestionIds } = await request.json()

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 })

  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  await reorderQuestions(eventId, orderedQuestionIds)
  return Response.json({ ok: true })
}
