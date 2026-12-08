import { z } from 'zod'
import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { reorderEventSongs } from '@/lib/db/eventSongs'

const bodySchema = z.object({
  list: z.enum(['must_play', 'do_not_play']),
  orderedIds: z.array(z.string().uuid()),
})

export async function PATCH(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body = bodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  await reorderEventSongs(auth.supabase, eventId, body.data.list, body.data.orderedIds)
  return Response.json({ ok: true })
}
