import { listQuestionsForEvent } from '@/lib/db/questions'
import { listTablesForEvent } from '@/lib/db/tables'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getEnabledApps } from '@/lib/db/eventApps'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { TriviaQuestionEditor } from './TriviaQuestionEditor'

export const instant = false

export default async function TriviaPage({
  params,
}: {
  params: Promise<{ eventId: string }>
}) {
  const { eventId } = await params

  const { event } = await requireDjOwnedEvent(eventId)

  const enabledApps = await getEnabledApps(eventId)
  if (!enabledApps.includes('trivia')) redirect(`/dj/${eventId}/settings`)

  const [questions, tables] = await Promise.all([listQuestionsForEvent(eventId), listTablesForEvent(eventId)])

  return (
    <main className="flex flex-col gap-4">
      {tables.length === 0 && (
        // Trivia is scored per table; tables live on the Guests tab (02 D5).
        <Card size="sm">
          <CardContent className="flex flex-col items-start gap-1 text-sm">
            <p>Trivia is scored per table, and this event has no tables yet.</p>
            <Link href={`/dj/${eventId}/guests`} className="font-medium text-primary underline-offset-4 hover:underline">
              Add tables in Guests
            </Link>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Questions</CardTitle>
        </CardHeader>
        <CardContent>
          <TriviaQuestionEditor eventId={eventId} initialQuestions={questions} />
        </CardContent>
      </Card>

      <Link href={`/dj/${event.id}/session`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
        Manage session
      </Link>
    </main>
  )
}
