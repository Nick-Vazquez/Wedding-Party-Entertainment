import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { getOrCreateSession } from '@/lib/db/sessions'
import { listQuestionsForEvent } from '@/lib/db/questions'
import { listTablesForEvent } from '@/lib/db/tables'
import DisplayClient from './DisplayClient'

export default async function DisplayPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return <main><p>Session not found.</p></main>
  }

  const session = await getOrCreateSession(event.id)
  const questions = await listQuestionsForEvent(event.id)
  const tables = await listTablesForEvent(event.id)

  // Strip correctChoiceIndex server-side — DisplayClient is a Client Component, so any
  // field present here gets serialized into the page payload sent to every venue guest's
  // browser, regardless of when/if the UI conditionally renders it (same bug as Task 7's
  // PlayClient leak). DisplayClient instead learns the correct answer, per question, only
  // after the DJ has actually revealed it, via /api/questions/[questionId]/correct-answer.
  const displayQuestions = questions.map((q) => ({ id: q.id, text: q.text, choices: q.choices }))

  return (
    <DisplayClient
      sessionId={session.id}
      initialStatus={session.status}
      initialCurrentQuestionId={session.currentQuestionId}
      questions={displayQuestions}
      tables={tables}
    />
  )
}
