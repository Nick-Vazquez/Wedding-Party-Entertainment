import { getOrCreateSession } from '@/lib/db/sessions'
import { listQuestionsForEvent } from '@/lib/db/questions'
import { listTablesForEvent } from '@/lib/db/tables'
import SessionControl from './SessionControl'

export default async function SessionPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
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
