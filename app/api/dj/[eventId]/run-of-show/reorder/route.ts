import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { listRunOfShow, reorderItems } from '@/lib/db/runOfShow'
import { reorderBodySchema } from '@/lib/domain/runOfShowInput'

export async function PATCH(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body = reorderBodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  // Must be a permutation of the event's items, or positions would collide or leave gaps.
  const current = await listRunOfShow(auth.supabase, eventId)
  const ids = body.data.ids
  const valid =
    ids.length === current.length &&
    new Set(ids).size === ids.length &&
    current.every((i) => ids.includes(i.id))
  if (!valid) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  await reorderItems(auth.supabase, eventId, ids)
  return Response.json({ ok: true })
}
