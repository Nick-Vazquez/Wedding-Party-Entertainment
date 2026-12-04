import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { DjFooter } from '@/components/DjFooter'
import { getSessionForEvent } from '@/lib/db/sessions'
import { listPublicQuestionsForEvent } from '@/lib/db/questions'
import { listTablesForEvent } from '@/lib/db/tables'
import { noindexMetadata } from '@/app/guestMetadata'
import DisplayClient from './DisplayClient'

export const instant = false
export const metadata = noindexMetadata

export default async function DisplayPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return <main><p>Session not found.</p></main>
  }

  // C3: read-only lookup — the display is also anonymous and must never trigger the
  // RLS-denied session INSERT path when the DJ hasn't opened session control yet.
  const session = await getSessionForEvent(event.id)
  const tables = await listTablesForEvent(event.id)

  if (!session) {
    return (
      <>
        <main><p>This event hasn&apos;t started yet. Ask your DJ to open session control.</p></main>
        <DjFooter footer={event.djFooter} variant="display" />
      </>
    )
  }

  // C1: read from the questions_public view, which structurally cannot return
  // correct_choice_index, instead of the base questions table. DisplayClient instead
  // learns each correct answer, per question, only once it has actually been revealed,
  // via /api/questions/[questionId]/correct-answer.
  const displayQuestions = await listPublicQuestionsForEvent(event.id)

  return (
    <>
      <DisplayClient
        sessionId={session.id}
        initialStatus={session.status}
        initialCurrentQuestionId={session.currentQuestionId}
        questions={displayQuestions}
        tables={tables}
      />
      <DjFooter footer={event.djFooter} variant="display" />
    </>
  )
}
