import { z } from 'zod'
import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { dismissQuestions, MarkFailedError } from '@/lib/db/questionnaireApply'

const bodySchema = z
  .object({
    changes: z
      .array(z.object({ questionId: z.string().min(1).max(100), fingerprint: z.string().min(1).max(100) }).strict())
      .min(1)
      .max(100),
  })
  .strict()

// Marks the couple's changes as reviewed without applying them. Same contract as apply.
export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body = bodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  let result
  try {
    result = await dismissQuestions(auth.supabase, eventId, body.data.changes)
  } catch (e) {
    if (e instanceof MarkFailedError) return Response.json({ error: 'MARK_FAILED' }, { status: 500 })
    throw e
  }
  if (result === null) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  if ('unknown' in result) return Response.json({ error: 'UNKNOWN_QUESTION', questionIds: result.unknown }, { status: 400 })
  return Response.json(result)
}
