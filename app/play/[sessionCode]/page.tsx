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

  // Strip correctChoiceIndex/order server-side — PlayClient is a Client Component,
  // so any field present here would be serialized into the guest's page payload.
  const guestQuestions = questions.map((q) => ({ id: q.id, text: q.text, choices: q.choices }))

  return (
    <PlayClient
      sessionId={session.id}
      initialStatus={session.status}
      initialCurrentQuestionId={session.currentQuestionId}
      questions={guestQuestions}
      tables={tables}
    />
  )
}
