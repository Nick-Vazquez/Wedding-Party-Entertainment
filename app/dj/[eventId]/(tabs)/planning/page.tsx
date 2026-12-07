import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getQuestionnaire } from '@/lib/db/questionnaires'
import { listEventSongs } from '@/lib/db/eventSongs'
import { getPlanning, listRunOfShow } from '@/lib/db/runOfShow'
import { listTemplates } from '@/lib/db/planningTemplates'
import { localStartMinutes } from '@/lib/domain/eventTime'
import { parseTemplates, templatesFor } from '@/lib/domain/planningTemplates'
import { runOfShowTemplateBodySchema, STANDARD_WEDDING } from '@/lib/domain/runOfShowTemplates'
import { questionnaireTemplateBodySchema } from '@/lib/domain/questionnaire'
import { STANDARD_WEDDING_QUESTIONNAIRE } from '@/lib/domain/questionnaireTemplates'
import { fingerprintAnswer } from '@/lib/domain/questionnaireApply'
import { plannedChanges } from '@/lib/db/questionnaireApply'
import { ChangesPanel } from './ChangesPanel'
import { QuestionnaireSection } from './QuestionnaireSection'
import { RunOfShowSection } from './RunOfShowSection'
import { SongsSection } from './SongsSection'

export const instant = false

export default async function PlanningPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { supabase, event } = await requireDjOwnedEvent(eventId)
  const [songs, items, planning, savedTemplates, questionnaire, savedQuestionnaireTemplates] = await Promise.all([
    listEventSongs(supabase, eventId),
    listRunOfShow(supabase, eventId),
    getPlanning(supabase, eventId),
    listTemplates('run_of_show'),
    getQuestionnaire(supabase, eventId),
    listTemplates('questionnaire'),
  ])
  const templates = templatesFor(
    [STANDARD_WEDDING],
    parseTemplates(savedTemplates, 'run_of_show', runOfShowTemplateBodySchema)
  ).map((t) => ({ id: t.id ?? 'standard', name: t.name }))
  const questionnaireTemplates = templatesFor(
    [STANDARD_WEDDING_QUESTIONNAIRE],
    parseTemplates(savedQuestionnaireTemplates, 'questionnaire', questionnaireTemplateBodySchema)
  ).map((t) => ({ id: t.id ?? 'standard', name: t.name }))
  const moments = items.flatMap((i) => (i.momentKey ? [{ key: i.momentKey, title: i.title }] : []))
  const runOfShowRevision = JSON.stringify([items.map((i) => [i.id, i.position, i.updatedAt]), planning])

  const changes = questionnaire
    ? plannedChanges(questionnaire, { items, songs }).map((c) => ({
        questionId: c.change.questionId,
        label: c.change.label,
        before: c.change.before,
        after: c.change.after,
        descriptions: c.descriptions,
        placeable: c.placeable,
        unplaceableReason: c.unplaceableReason,
        fingerprint: fingerprintAnswer(c.change.after),
      }))
    : []

  const songsRevision = songs.map((s) => `${s.id}:${s.list}:${s.position}:${s.note ?? ''}`).join('|')

  return (
    <main className="flex flex-col gap-4">
      <ChangesPanel eventId={eventId} changes={changes} />
      {/* Keyed on server state so a router.refresh() remounts with fresh props. */}
      <RunOfShowSection
        key={runOfShowRevision}
        eventId={eventId}
        initialItems={items}
        initialPlanning={planning}
        templates={templates}
        startMinutes={localStartMinutes(event.startsAt, event.timezone)}
      />
      <QuestionnaireSection
        eventId={eventId}
        exists={questionnaire !== null}
        initialTitle={questionnaire?.title ?? 'Plan your music'}
        initialIntro={questionnaire?.intro ?? ''}
        initialQuestions={questionnaire?.questions ?? []}
        answeredIds={Object.keys(questionnaire?.answers ?? {})}
        templates={questionnaireTemplates}
        moments={moments}
        linkActive={questionnaire?.linkActive ?? false}
        tokenCreatedAt={questionnaire?.tokenCreatedAt ?? null}
        locked={questionnaire?.lockedAt != null}
      />
      {/* Keyed on server state so a router.refresh() remounts with fresh props. */}
      <SongsSection key={songsRevision} eventId={eventId} initialSongs={songs} />
    </main>
  )
}
