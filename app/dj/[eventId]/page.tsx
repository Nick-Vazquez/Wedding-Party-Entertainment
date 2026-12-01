import { createTable, listTablesForEvent } from '@/lib/db/tables'
import { createQuestion, listQuestionsForEvent } from '@/lib/db/questions'
import { redirect } from 'next/navigation'

export default async function EventDetail({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const tables = await listTablesForEvent(eventId)
  const questions = await listQuestionsForEvent(eventId)

  async function addTableAction(formData: FormData) {
    'use server'
    await createTable(eventId, String(formData.get('label') ?? ''))
    redirect(`/dj/${eventId}`)
  }

  async function addQuestionAction(formData: FormData) {
    'use server'
    const text = String(formData.get('text') ?? '')
    const choices = String(formData.get('choices') ?? '').split(',').map((c) => c.trim())
    const correctChoiceIndex = Number(formData.get('correctChoiceIndex') ?? 0)
    const currentQuestions = await listQuestionsForEvent(eventId)
    await createQuestion(eventId, currentQuestions.length, text, choices, correctChoiceIndex)
    redirect(`/dj/${eventId}`)
  }

  return (
    <main>
      <h1>Tables</h1>
      <ul>{tables.map((t) => <li key={t.id}>{t.label}</li>)}</ul>
      <form action={addTableAction}>
        <input name="label" placeholder="Table label" required />
        <button type="submit">Add table</button>
      </form>

      <h1>Questions</h1>
      <ol>{questions.map((q) => <li key={q.id}>{q.text}</li>)}</ol>
      <form action={addQuestionAction}>
        <input name="text" placeholder="Question text" required />
        <input name="choices" placeholder="Comma-separated choices" required />
        <input name="correctChoiceIndex" type="number" min="0" required />
        <button type="submit">Add question</button>
      </form>

      <a href={`/dj/${eventId}/session`}>Start session</a>
    </main>
  )
}
