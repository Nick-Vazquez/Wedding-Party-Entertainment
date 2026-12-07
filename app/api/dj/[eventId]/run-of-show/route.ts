import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { getEventById } from '@/lib/db/events'
import { listTemplates } from '@/lib/db/planningTemplates'
import { insertItem, lastPosition, listRunOfShow, replaceWithTemplate } from '@/lib/db/runOfShow'
import { localStartMinutes } from '@/lib/domain/eventTime'
import { parseTemplates } from '@/lib/domain/planningTemplates'
import { applyTemplateBodySchema, itemCreateSchema } from '@/lib/domain/runOfShowInput'
import { itemsFromTemplate, runOfShowTemplateBodySchema, STANDARD_WEDDING } from '@/lib/domain/runOfShowTemplates'

type Ctx = { params: Promise<{ eventId: string }> }

// Add an item.
export async function POST(request: Request, { params }: Ctx) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body = itemCreateSchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })
  const { afterPosition, ...fields } = body.data

  const after = afterPosition === undefined ? await lastPosition(auth.supabase, eventId) : afterPosition
  const result = await insertItem(auth.supabase, eventId, { ...fields, title: fields.title }, after)
  if ('error' in result) return Response.json({ error: 'MOMENT_EXISTS' }, { status: 409 })
  return Response.json({ item: result.item })
}

// Apply a template, replacing existing items only when replace === true.
export async function PUT(request: Request, { params }: Ctx) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body = applyTemplateBodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  let template = STANDARD_WEDDING.body
  if (body.data.template !== 'standard') {
    const saved = parseTemplates(await listTemplates('run_of_show'), 'run_of_show', runOfShowTemplateBodySchema)
    const found = saved.find((t) => t.id === body.data.template)
    if (!found) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
    template = found.body
  }

  const existing = await listRunOfShow(auth.supabase, eventId)
  if (existing.length > 0 && body.data.replace !== true) {
    return Response.json({ error: 'HAS_ITEMS' }, { status: 409 })
  }

  const event = await getEventById(eventId)
  const start = localStartMinutes(event?.startsAt ?? null, event?.timezone ?? null)
  await replaceWithTemplate(auth.supabase, eventId, itemsFromTemplate(template, start))
  return Response.json({ items: await listRunOfShow(auth.supabase, eventId) })
}
