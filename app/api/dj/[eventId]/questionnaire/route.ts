import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { getQuestionnaire, replaceQuestions, upsertQuestionnaire } from '@/lib/db/questionnaires'
import { listTemplates } from '@/lib/db/planningTemplates'
import { parseTemplates } from '@/lib/domain/planningTemplates'
import { questionnaireTemplateBodySchema, type QuestionnairePatch } from '@/lib/domain/questionnaire'
import { instantiateQuestions, STANDARD_WEDDING_QUESTIONNAIRE } from '@/lib/domain/questionnaireTemplates'
import { applyTemplateBodySchema, InvalidInputError } from '@/lib/domain/runOfShowInput'

type Ctx = { params: Promise<{ eventId: string }> }

// Edit the title, intro and/or the whole questions array. Nothing is silently dropped.
export async function PATCH(request: Request, { params }: Ctx) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body: unknown = await request.json().catch(() => null)
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return Response.json({ error: 'INVALID_BODY' }, { status: 400 })
  }
  const { title, intro, questions } = body as QuestionnairePatch
  try {
    await upsertQuestionnaire(auth.supabase, eventId, {
      ...(title !== undefined && { title }),
      ...(intro !== undefined && { intro }),
      ...(questions !== undefined && { questions }),
    })
  } catch (e) {
    if (e instanceof InvalidInputError) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })
    throw e
  }
  return Response.json({ ok: true })
}

// Apply a template, replacing existing questions only when replace === true.
export async function PUT(request: Request, { params }: Ctx) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body = applyTemplateBodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  let template = STANDARD_WEDDING_QUESTIONNAIRE.body
  if (body.data.template !== 'standard') {
    const saved = parseTemplates(await listTemplates('questionnaire'), 'questionnaire', questionnaireTemplateBodySchema)
    const found = saved.find((t) => t.id === body.data.template)
    if (!found) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
    template = found.body
  }

  const existing = await getQuestionnaire(auth.supabase, eventId)
  if (existing && existing.questions.length > 0 && body.data.replace !== true) {
    return Response.json({ error: 'HAS_QUESTIONS' }, { status: 409 })
  }

  const patch = {
    title: template.title.trim() || 'Plan your music',
    intro: template.intro,
    questions: instantiateQuestions(template.questions),
  }
  try {
    await replaceQuestions(auth.supabase, eventId, patch)
  } catch (e) {
    // A saved template can predate limits the data layer now enforces.
    if (e instanceof InvalidInputError) return Response.json({ error: 'INVALID_TEMPLATE' }, { status: 422 })
    throw e
  }
  return Response.json(patch)
}
