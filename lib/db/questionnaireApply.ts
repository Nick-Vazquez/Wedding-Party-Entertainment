import type { SupabaseClient } from '@supabase/supabase-js'
import { describeAction, diffAnswers, fingerprintAnswer, planApply, recordSeen, type ApplyAction, type ApplyContext, type Change } from '@/lib/domain/questionnaireApply'
import type { Answers } from '@/lib/domain/questionnaire'
import { isValidPhone } from '@/lib/domain/planning'
import { InvalidInputError } from '@/lib/domain/runOfShowInput'
import { addEventSong, listEventSongs, removeEventSong } from './eventSongs'
import { getQuestionnaire, markApplied, type QuestionnaireRow } from './questionnaires'
import { getPlanning, listRunOfShow, updateItem, updatePlanning } from './runOfShow'

export type PlannedChange = {
  change: Change
  actions: ApplyAction[]
  descriptions: string[]
  placeable: boolean
  // Why it can't be placed (null when it can).
  unplaceableReason: string | null
}

export type ApplyRequest = { questionId: string; fingerprint: string }

export class MarkFailedError extends Error {}

export type ApplyResult = {
  applied: string[]
  failed: { questionId: string; reason: string }[]
  unplaceable: string[]
  // The couple's answer differs from what the DJ reviewed: not applied, not marked.
  changed: string[]
}

export function plannedChanges(q: QuestionnaireRow, ctx: ApplyContext): PlannedChange[] {
  return diffAnswers(q.questions, q.appliedAnswers, q.answers).flatMap((change) => {
    const question = q.questions.find((x) => x.id === change.questionId)
    if (!question) return []
    const actions = planApply(change, question, ctx)
    const blocked = actions.find((a) => a.kind === 'unplaceable')
    return [
      {
        change,
        actions,
        descriptions: actions.map((a) => describeAction(a, ctx)),
        placeable: !blocked,
        unplaceableReason: blocked?.kind === 'unplaceable' ? blocked.reason : null,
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

// updateItem returns null when the row is gone: that is a failure, not a success.
function requireItem(item: unknown): void {
  if (!item) throw new Error('Run of show item no longer exists')
}

// Runs one question's actions in order. Removal only ever touches source='client' rows:
// the planner lists only those, and it is re-checked against fresh rows here as a backstop.
export async function executeApply(supabase: SupabaseClient, eventId: string, actions: ApplyAction[]): Promise<void> {
  for (const a of actions) {
    switch (a.kind) {
      case 'set_moment_song':
        await requireItem(await updateItem(supabase, eventId, a.itemId, { song: a.song, songNote: a.note }))
        break
      case 'set_moment_people':
        await requireItem(await updateItem(supabase, eventId, a.itemId, { people: a.people }))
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
      case 'set_contact_name':
        await updatePlanning(supabase, eventId, { contactName: a.text })
        break
      case 'set_contact_phone':
        // Checked here (not only by updatePlanning) so the DJ sees why it failed.
        if (!isValidPhone(a.text)) throw new InvalidInputError('Not a valid phone number')
        await updatePlanning(supabase, eventId, { contactPhone: a.text })
        break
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

// Loads fresh state, re-plans, and applies only the questions whose current answer still matches
// the fingerprint the DJ reviewed; then records the applied ones in one write.
// null: no questionnaire. { unknown }: an id that isn't in the current diff.
export async function applyQuestions(
  supabase: SupabaseClient,
  eventId: string,
  requested: ApplyRequest[]
): Promise<ApplyResult | { unknown: string[] } | null> {
  const pending = await loadPendingChanges(supabase, eventId)
  if (!pending) return null
  const { questionnaire, changes } = pending
  const unknown = requested.filter((r) => !changes.some((c) => c.change.questionId === r.questionId))
  if (unknown.length) return { unknown: unknown.map((r) => r.questionId) }

  const result: ApplyResult = { applied: [], failed: [], unplaceable: [], changed: [] }
  const seen = new Set<string>()
  for (const { questionId: id, fingerprint } of requested) {
    if (seen.has(id)) continue
    seen.add(id)
    const planned = changes.find((c) => c.change.questionId === id)!
    if (fingerprintAnswer(planned.change.after) !== fingerprint) {
      result.changed.push(id)
      continue
    }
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
    try {
      await markApplied(supabase, eventId, recordSeen(questionnaire.appliedAnswers, questionnaire.answers, result.applied))
    } catch {
      throw new MarkFailedError('Could not record applied answers')
    }
  }
  return result
}

export type DismissResult = { dismissed: string[]; changed: string[] }

// Marks changes as reviewed without touching the run of show or song lists. Same fingerprint
// guard as apply: an answer the couple changed since the DJ looked is not dismissed.
export async function dismissQuestions(
  supabase: SupabaseClient,
  eventId: string,
  requested: ApplyRequest[]
): Promise<DismissResult | { unknown: string[] } | null> {
  const q = await getQuestionnaire(supabase, eventId)
  if (!q) return null
  const changes = diffAnswers(q.questions, q.appliedAnswers, q.answers)
  const unknown = requested.filter((r) => !changes.some((c) => c.questionId === r.questionId))
  if (unknown.length) return { unknown: unknown.map((r) => r.questionId) }

  const result: DismissResult = { dismissed: [], changed: [] }
  for (const { questionId: id, fingerprint } of requested) {
    if (result.dismissed.includes(id) || result.changed.includes(id)) continue
    const change = changes.find((c) => c.questionId === id)!
    if (fingerprintAnswer(change.after) !== fingerprint) result.changed.push(id)
    else result.dismissed.push(id)
  }
  if (result.dismissed.length) {
    try {
      await markApplied(supabase, eventId, recordSeen(q.appliedAnswers, q.answers, result.dismissed))
    } catch {
      throw new MarkFailedError('Could not record dismissed answers')
    }
  }
  return result
}
