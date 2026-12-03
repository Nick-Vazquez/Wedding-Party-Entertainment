import { createQuestion, listQuestionsForEvent } from '@/lib/db/questions'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getEnabledApps } from '@/lib/db/eventApps'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'

export const instant = false

export default async function TriviaPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>
  searchParams: Promise<{ saved?: string }>
}) {
  const { eventId } = await params
  const { saved } = await searchParams

  const { event } = await requireDjOwnedEvent(eventId)

  const enabledApps = await getEnabledApps(eventId)
  if (!enabledApps.includes('trivia')) redirect(`/dj/${eventId}/settings`)

  const questions = await listQuestionsForEvent(eventId)

  async function addQuestionAction(formData: FormData) {
    'use server'
    const text = String(formData.get('text') ?? '')
    const choices = String(formData.get('choices') ?? '').split(',').map((c) => c.trim())
    const correctChoiceIndex = Number(formData.get('correctChoiceIndex') ?? 0)
    const currentQuestions = await listQuestionsForEvent(eventId)
    await createQuestion(eventId, currentQuestions.length, text, choices, correctChoiceIndex)
    redirect(`/dj/${eventId}/trivia?saved=question`)
  }

  return (
    <main className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Questions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {saved === 'question' && (
            <Alert>
              <AlertDescription>Question added.</AlertDescription>
            </Alert>
          )}
          <ol className="flex flex-col gap-2 list-decimal pl-5">
            {questions.map((q) => (
              <li key={q.id}>{q.text}</li>
            ))}
          </ol>
          <form action={addQuestionAction} className="flex items-center gap-2">
            <Input name="text" placeholder="Question text" required />
            <Input name="choices" placeholder="Comma-separated choices" required />
            <Input name="correctChoiceIndex" type="number" min="0" required className="w-24" />
            <Button type="submit">Add question</Button>
          </form>
        </CardContent>
      </Card>

      <Link href={`/dj/${event.id}/session`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
        Manage session
      </Link>
    </main>
  )
}
