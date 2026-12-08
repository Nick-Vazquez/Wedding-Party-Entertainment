import { GuestPage } from '@/components/GuestPage'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { DjFooter } from '@/components/DjFooter'
import { getSessionForEvent } from '@/lib/db/sessions'
import { listPublicQuestionsForEvent } from '@/lib/db/questions'
import { listTablesForEvent } from '@/lib/db/tables'
import { noindexMetadata } from '@/app/guestMetadata'
import { PhaseWatcher } from '@/components/PhaseWatcher'
import { currentPhase } from '@/lib/guestPhase'
import { EventOver } from '@/components/EventOver'
import PlayClient from './PlayClient'

export const instant = false
export const metadata = noindexMetadata

export default async function PlayPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return <GuestPage><p>Session not found. Check the code and try again.</p></GuestPage>
  }

  const { phase, changesAt, now } = currentPhase(event)
  const watcher = <PhaseWatcher eventId={event.id} changesAt={changesAt} now={now} />

  if (phase === 'ended') {
    return (
      <>
        {watcher}
        <EventOver event={event} />
      </>
    )
  }

  if (phase === 'pre-event') {
    return (
      <>
        {watcher}
        <GuestPage>
          <p className="text-sm text-muted-foreground">Trivia isn&apos;t open yet.</p>
        </GuestPage>
        <DjFooter footer={event.djFooter} />
      </>
    )
  }

  // C3: read-only lookup — guests must never trigger the session INSERT path, which
  // is RLS-denied for anonymous visitors. Table QR codes are typically scanned
  // before the DJ opens session control, so "no session yet" is a normal state.
  const session = await getSessionForEvent(event.id)
  const tables = await listTablesForEvent(event.id)

  if (!session) {
    return (
      <>
        {watcher}
        <GuestPage><p>This event hasn&apos;t started yet. Ask your DJ to open session control.</p></GuestPage>
        <DjFooter footer={event.djFooter} />
      </>
    )
  }

  // C1: read from the questions_public view, which structurally cannot return
  // correct_choice_index, instead of the base questions table.
  const guestQuestions = await listPublicQuestionsForEvent(event.id)

  return (
    <>
      {watcher}
      <PlayClient
        eventId={event.id}
        eventCode={event.originalJoinCode}
        sessionId={session.id}
        initialStatus={session.status}
        initialCurrentQuestionId={session.currentQuestionId}
        questions={guestQuestions}
        tables={tables}
      />
      <DjFooter footer={event.djFooter} />
    </>
  )
}
