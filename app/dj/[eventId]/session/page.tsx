import { getOrCreateSession } from '@/lib/db/sessions'
import { listQuestionsForEvent } from '@/lib/db/questions'
import { listTablesForEvent } from '@/lib/db/tables'
import { getEventById } from '@/lib/db/events'
import { createClient } from '@/lib/supabase/serverClient'
import { redirect } from 'next/navigation'
import SessionControl from './SessionControl'

export const instant = false

export default async function SessionPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params

  // I6: this page ships the full question list, including correct_choice_index, to
  // a Client Component — it must never render for anyone but the owning DJ.
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) redirect('/dj')

  const session = await getOrCreateSession(eventId)
  const questions = await listQuestionsForEvent(eventId)
  const tables = await listTablesForEvent(eventId)

  return (
    <SessionControl
      eventId={eventId}
      sessionId={session.id}
      initialStatus={session.status}
      initialCurrentQuestionId={session.currentQuestionId}
      questions={questions}
      tables={tables}
    />
  )
}
