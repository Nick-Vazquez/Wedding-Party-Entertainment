import { upsertAnswer } from '@/lib/db/answers'

export async function POST(request: Request) {
  const { sessionId, questionId, tableId, choiceIndex } = await request.json()
  await upsertAnswer(sessionId, questionId, tableId, choiceIndex)
  return Response.json({ ok: true })
}
