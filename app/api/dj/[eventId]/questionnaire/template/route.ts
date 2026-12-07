import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { getQuestionnaire } from '@/lib/db/questionnaires'
import { saveTemplate } from '@/lib/db/planningTemplates'
import { saveTemplateBodySchema } from '@/lib/domain/runOfShowInput'

export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body = saveTemplateBodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  const q = await getQuestionnaire(auth.supabase, eventId)
  if (!q || q.questions.length === 0) return Response.json({ error: 'EMPTY' }, { status: 409 })
  // Questions only: answers and the link never go into a template.
  const { id } = await saveTemplate('questionnaire', body.data.name, {
    title: q.title,
    intro: q.intro,
    questions: q.questions,
  })
  return Response.json({ id })
}
