import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { applyShift, listRunOfShow } from '@/lib/db/runOfShow'
import { shiftFollowing } from '@/lib/domain/runOfShow'
import { shiftBodySchema } from '@/lib/domain/runOfShowInput'

export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body = shiftBodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  const items = await listRunOfShow(auth.supabase, eventId)
  if (!items.some((i) => i.id === body.data.itemId)) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  const changes = shiftFollowing(items, body.data.itemId, body.data.deltaMinutes)
  await applyShift(auth.supabase, eventId, changes)
  return Response.json({ changes })
}
