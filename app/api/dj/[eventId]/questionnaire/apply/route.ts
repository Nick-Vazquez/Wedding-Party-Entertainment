import { z } from 'zod'
import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { applyQuestions } from '@/lib/db/questionnaireApply'

const bodySchema = z
  .object({ questionIds: z.union([z.literal('all'), z.array(z.string().min(1).max(100)).min(1).max(100)]) })
  .strict()

// Never trusts client actions: state is reloaded and re-planned here.
export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body = bodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  const result = await applyQuestions(auth.supabase, eventId, body.data.questionIds)
  if (result === null) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  if ('unknown' in result) return Response.json({ error: 'UNKNOWN_QUESTION', questionIds: result.unknown }, { status: 400 })
  return Response.json(result)
}
