import { Suspense } from 'react'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getQuestionnaire } from '@/lib/db/questionnaires'
import { listRunOfShow } from '@/lib/db/runOfShow'
import { listTemplates } from '@/lib/db/planningTemplates'
import { parseTemplates, templatesFor } from '@/lib/domain/planningTemplates'
import { questionnaireTemplateBodySchema } from '@/lib/domain/questionnaire'
import { STANDARD_WEDDING_QUESTIONNAIRE } from '@/lib/domain/questionnaireTemplates'
import { QuestionnaireSection } from '../QuestionnaireSection'

export const instant = false

export default async function QuestionnairePage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { supabase } = await requireDjOwnedEvent(eventId)
  const [items, questionnaire, savedTemplates] = await Promise.all([
    listRunOfShow(supabase, eventId),
    getQuestionnaire(supabase, eventId),
    listTemplates('questionnaire'),
  ])
  const templates = templatesFor(
    [STANDARD_WEDDING_QUESTIONNAIRE],
    parseTemplates(savedTemplates, 'questionnaire', questionnaireTemplateBodySchema)
  ).map((t) => ({ id: t.id ?? 'standard', name: t.name }))
  const moments = items.flatMap((i) => (i.momentKey ? [{ key: i.momentKey, title: i.title }] : []))

  return (
    // useSearchParams (open question, S7) needs a boundary under cacheComponents.
    <Suspense>
      <QuestionnaireSection
        eventId={eventId}
        exists={questionnaire !== null}
        initialTitle={questionnaire?.title ?? 'Plan your music'}
        initialIntro={questionnaire?.intro ?? ''}
        initialQuestions={questionnaire?.questions ?? []}
        // parseAnswers builds a null-prototype object; Client Component props must be plain.
        answers={{ ...questionnaire?.answers }}
        templates={templates}
        moments={moments}
        linkActive={questionnaire?.linkActive ?? false}
        tokenCreatedAt={questionnaire?.tokenCreatedAt ?? null}
        locked={questionnaire?.lockedAt != null}
      />
    </Suspense>
  )
}
