import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { getOrCreateSession } from '@/lib/db/sessions'
import { listQuestionsForEvent } from '@/lib/db/questions'
import { listTablesForEvent } from '@/lib/db/tables'
import PlayClient from './PlayClient'

export default async function PlayPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return <main><p>Session not found. Check the code and try again.</p></main>
  }

  const session = await getOrCreateSession(event.id)
  const questions = await listQuestionsForEvent(event.id)
  const tables = await listTablesForEvent(event.id)

  return (
    <PlayClient
      sessionId={session.id}
      initialStatus={session.status}
      initialCurrentQuestionId={session.currentQuestionId}
      questions={questions}
      tables={tables}
    />
  )
}
