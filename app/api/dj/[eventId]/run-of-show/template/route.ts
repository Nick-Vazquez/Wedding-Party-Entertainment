import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { saveTemplate } from '@/lib/db/planningTemplates'
import { listRunOfShow } from '@/lib/db/runOfShow'
import { saveTemplateBodySchema } from '@/lib/domain/runOfShowInput'
import { templateFromItems } from '@/lib/domain/runOfShowTemplates'

export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body = saveTemplateBodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  const items = await listRunOfShow(auth.supabase, eventId)
  const { id } = await saveTemplate('run_of_show', body.data.name, templateFromItems(items))
  return Response.json({ id })
}
