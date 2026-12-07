import type { SupabaseClient } from '@supabase/supabase-js'
import { describeAction, diffAnswers, planApply, type ApplyAction, type ApplyContext, type Change } from '@/lib/domain/questionnaireApply'
import type { Answers } from '@/lib/domain/questionnaire'
import { addEventSong, listEventSongs, removeEventSong } from './eventSongs'
import { getQuestionnaire, markApplied, type QuestionnaireRow } from './questionnaires'
import { getPlanning, listRunOfShow, updateItem, updatePlanning } from './runOfShow'

export type PlannedChange = { change: Change; actions: ApplyAction[]; descriptions: string[]; placeable: boolean }

export type ApplyResult = {
  applied: string[]
  failed: { questionId: string; reason: string }[]
  unplaceable: string[]
}

export function plannedChanges(q: QuestionnaireRow, ctx: ApplyContext): PlannedChange[] {
  return diffAnswers(q.questions, q.appliedAnswers, q.answers).flatMap((change) => {
    const question = q.questions.find((x) => x.id === change.questionId)
    if (!question) return []
    const actions = planApply(change, question, ctx)
    return [
      {
        change,
        actions,
        descriptions: actions.map((a) => describeAction(a, ctx)),
        placeable: !actions.some((a) => a.kind === 'unplaceable'),
      },
    ]
  })
}

// Cheap: one questionnaire read, no run-of-show or songs needed to know whether anything changed.
export async function hasPendingChanges(supabase: SupabaseClient, eventId: string): Promise<boolean> {
  const q = await getQuestionnaire(supabase, eventId)
  return q !== null && diffAnswers(q.questions, q.appliedAnswers, q.answers).length > 0
}

export async function loadPendingChanges(
  supabase: SupabaseClient,
  eventId: string
): Promise<{ questionnaire: QuestionnaireRow; ctx: ApplyContext; changes: PlannedChange[] } | null> {
  const [questionnaire, items, songs] = await Promise.all([
    getQuestionnaire(supabase, eventId),
    listRunOfShow(supabase, eventId),
    listEventSongs(supabase, eventId),
  ])
  if (!questionnaire) return null
  const ctx = { items, songs }
  return { questionnaire, ctx, changes: plannedChanges(questionnaire, ctx) }
}

// Runs one question's actions in order. Removal only ever touches source='client' rows:
// the planner lists only those, and it is re-checked against fresh rows here as a backstop.
export async function executeApply(supabase: SupabaseClient, eventId: string, actions: ApplyAction[]): Promise<void> {
  for (const a of actions) {
    switch (a.kind) {
      case 'set_moment_song':
        await updateItem(supabase, eventId, a.itemId, { song: a.song, songNote: a.note })
        break
      case 'set_moment_people':
        await updateItem(supabase, eventId, a.itemId, { people: a.people })
        break
      case 'set_couple_people': {
        const current = await getPlanning(supabase, eventId)
        await updatePlanning(supabase, eventId, { couple: { people: a.people, introduction: current.couple.introduction } })
        break
      }
      case 'set_couple_introduction': {
        const current = await getPlanning(supabase, eventId)
        await updatePlanning(supabase, eventId, { couple: { people: current.couple.people, introduction: a.text } })
        break
      }
      case 'add_songs':
        // DUPLICATE means it is already on the list, which is the goal.
        for (const song of a.songs) await addEventSong(supabase, eventId, a.list, song, null, 'client')
        break
      case 'remove_client_songs': {
        const rows = await listEventSongs(supabase, eventId, a.list)
        for (const id of a.songIds) {
          if (rows.find((r) => r.id === id)?.source === 'client') await removeEventSong(supabase, eventId, id)
        }
        break
      }
      case 'mark_seen':
      case 'unplaceable':
        break
    }
  }
}

// Loads fresh state, re-plans, applies the requested questions, then records them as applied
// in one write. null: no questionnaire. { unknown }: an id that isn't in the current diff.
export async function applyQuestions(
  supabase: SupabaseClient,
  eventId: string,
  requested: string[] | 'all'
): Promise<ApplyResult | { unknown: string[] } | null> {
  const pending = await loadPendingChanges(supabase, eventId)
  if (!pending) return null
  const { questionnaire, changes } = pending
  const ids = requested === 'all' ? changes.map((c) => c.change.questionId) : requested
  const unknown = ids.filter((id) => !changes.some((c) => c.change.questionId === id))
  if (unknown.length) return { unknown }

  const result: ApplyResult = { applied: [], failed: [], unplaceable: [] }
  for (const id of new Set(ids)) {
    const planned = changes.find((c) => c.change.questionId === id)!
    if (!planned.placeable) {
      result.unplaceable.push(id)
      continue
    }
    try {
      await executeApply(supabase, eventId, planned.actions)
      result.applied.push(id)
    } catch (e) {
      result.failed.push({ questionId: id, reason: e instanceof Error ? e.message : 'Failed' })
    }
  }
  if (result.applied.length) {
    const next: Answers = { ...questionnaire.appliedAnswers }
    for (const id of result.applied) {
      if (Object.hasOwn(questionnaire.answers, id)) next[id] = questionnaire.answers[id]
      else delete next[id]
    }
    await markApplied(supabase, eventId, next)
  }
  return result
}
