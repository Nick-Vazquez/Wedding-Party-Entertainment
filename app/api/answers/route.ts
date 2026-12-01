import { upsertAnswer } from '@/lib/db/answers'

export async function POST(request: Request) {
  const { sessionId, questionId, tableId, choiceIndex } = await request.json()

  // Minor: clamp to a plausible range so obvious input tampering (e.g. -1, which
  // would collide with DisplayClient's internal "unknown correct answer" sentinel)
  // can't reach the database. Not full validation — this is the same class of
  // input-tampering the spec excludes.
  if (
    typeof sessionId !== 'string' ||
    typeof questionId !== 'string' ||
    typeof tableId !== 'string' ||
    !Number.isInteger(choiceIndex) ||
    choiceIndex < 0
  ) {
    return Response.json({ error: 'invalid request' }, { status: 400 })
  }

  await upsertAnswer(sessionId, questionId, tableId, choiceIndex)
  return Response.json({ ok: true })
}
