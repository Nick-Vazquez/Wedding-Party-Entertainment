import { authorizeDjEvent, isUuid } from '@/lib/auth/djEventApi'
import { deleteItem, updateItem } from '@/lib/db/runOfShow'
import { itemPatchSchema } from '@/lib/domain/runOfShowInput'

type Ctx = { params: Promise<{ eventId: string; itemId: string }> }

export async function PATCH(request: Request, { params }: Ctx) {
  const { eventId, itemId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response
  if (!isUuid(itemId)) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })

  const body = itemPatchSchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  const item = await updateItem(auth.supabase, eventId, itemId, body.data)
  if (!item) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  return Response.json({ item })
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const { eventId, itemId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response
  if (!isUuid(itemId)) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })

  const deleted = await deleteItem(auth.supabase, eventId, itemId)
  if (!deleted) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  return Response.json({ ok: true })
}
