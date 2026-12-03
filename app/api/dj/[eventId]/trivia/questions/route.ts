import { getEventById } from '@/lib/db/events'
import { createQuestion, getNextQuestionOrder } from '@/lib/db/questions'
import { createClient } from '@/lib/supabase/serverClient'

export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { text, choices, correctChoiceIndex } = await request.json()

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 })

  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  const order = await getNextQuestionOrder(eventId)
  const { id } = await createQuestion(eventId, order, text, choices, correctChoiceIndex)
  return Response.json({ id }, { status: 201 })
}
