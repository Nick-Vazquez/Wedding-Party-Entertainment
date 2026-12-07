import type { SupabaseClient } from '@supabase/supabase-js'
import {
  parseAnswers,
  parseQuestions,
  validateQuestionnairePatch,
  type Answers,
  type Question,
  type QuestionnairePatch,
} from '@/lib/domain/questionnaire'

// DJ side: the owner's client, scoped by event_id under owner-only RLS.
// The token hash is never handed back; the portal only needs to know a link is on.
export type QuestionnaireRow = {
  eventId: string
  title: string
  intro: string
  questions: Question[]
  linkActive: boolean
  tokenCreatedAt: string | null
  answers: Answers
  answersUpdatedAt: string | null
  submittedAt: string | null
  appliedAnswers: Answers
  lockedAt: string | null
  updatedAt: string
}

const COLUMNS =
  'event_id, title, intro, questions, token_hash, token_created_at, answers, answers_updated_at, submitted_at, applied_answers, locked_at, updated_at'

export async function getQuestionnaire(supabase: SupabaseClient, eventId: string): Promise<QuestionnaireRow | null> {
  const { data, error } = await supabase.from('questionnaires').select(COLUMNS).eq('event_id', eventId).maybeSingle()
  if (error) throw error
  if (!data) return null
  const questions = parseQuestions(data.questions)
  return {
    eventId: data.event_id,
    title: data.title,
    intro: data.intro,
    questions,
    linkActive: data.token_hash !== null,
    tokenCreatedAt: data.token_created_at,
    answers: parseAnswers(questions, data.answers),
    answersUpdatedAt: data.answers_updated_at,
    submittedAt: data.submitted_at,
    appliedAnswers: parseAnswers(questions, data.applied_answers),
    lockedAt: data.locked_at,
    updatedAt: data.updated_at,
  }
}

// Creates the row on first write; only the given fields change on an existing row.
// Throws InvalidInputError for out-of-limit input, like updateItem/updatePlanning.
export async function upsertQuestionnaire(
  supabase: SupabaseClient,
  eventId: string,
  patch: QuestionnairePatch
): Promise<void> {
  const fields = validateQuestionnairePatch(patch)
  const { data, error } = await supabase
    .from('questionnaires')
    .upsert({ event_id: eventId, ...fields }, { onConflict: 'event_id' })
    .select('event_id')
  if (error) throw error
  assertWritten(data)
}

// Template replace: new questions get new ids, so the old answers can't belong to them.
// Clears answers and the submitted state in the same write.
export async function replaceQuestions(
  supabase: SupabaseClient,
  eventId: string,
  patch: Required<QuestionnairePatch>
): Promise<void> {
  const fields = validateQuestionnairePatch(patch)
  const { data, error } = await supabase
    .from('questionnaires')
    .upsert(
      {
        event_id: eventId,
        ...fields,
        answers: {},
        applied_answers: {},
        submitted_at: null,
        answers_updated_at: null,
      },
      { onConflict: 'event_id' }
    )
    .select('event_id')
  if (error) throw error
  assertWritten(data)
}

// null turns the link off. Pass only a hash from generatePlanToken, never the token.
export async function setTokenHash(supabase: SupabaseClient, eventId: string, hash: string | null): Promise<void> {
  const { data, error } = await supabase
    .from('questionnaires')
    .upsert(
      { event_id: eventId, token_hash: hash, token_created_at: hash ? new Date().toISOString() : null },
      { onConflict: 'event_id' }
    )
    .select('event_id')
  if (error) throw error
  assertWritten(data)
}

export async function setLocked(supabase: SupabaseClient, eventId: string, locked: boolean): Promise<void> {
  const { data, error } = await supabase
    .from('questionnaires')
    .update({ locked_at: locked ? new Date().toISOString() : null })
    .eq('event_id', eventId)
    .select('event_id')
  if (error) throw error
  assertWritten(data)
}

export async function markApplied(supabase: SupabaseClient, eventId: string, appliedAnswers: Answers): Promise<void> {
  const { data, error } = await supabase
    .from('questionnaires')
    .update({ applied_answers: appliedAnswers })
    .eq('event_id', eventId)
    .select('event_id')
  if (error) throw error
  assertWritten(data)
}

// RLS hides rows rather than erroring, so a missing or foreign questionnaire is a 0-row write.
function assertWritten(rows: unknown[] | null): void {
  if (!rows || rows.length === 0) throw new Error('Questionnaire not found')
}

// Couple side: an anon client and the token's hash (hashPlanToken), only through the
// security-definer token functions (0055).
export type PlanDjFooter = {
  businessName: string | null
  logoUrl: string | null
  bookingUrl: string | null
  instagramHandle: string | null
}

export type PlanView = {
  eventName: string
  startsAt: string | null
  timezone: string | null
  djFooter: PlanDjFooter | null
  title: string
  intro: string
  questions: Question[]
  answers: Answers
  submitted: boolean
  locked: boolean
}

export type PlanWriteResult = 'ok' | 'locked' | 'inactive' | 'invalid'

// null for an unknown or turned-off link.
export async function loadForToken(supabase: SupabaseClient, hash: string): Promise<PlanView | null> {
  const { data, error } = await supabase.rpc('questionnaire_for_token', { p_hash: hash })
  if (error) throw error
  if (!data) return null
  const questions = parseQuestions(data.questions)
  return {
    eventName: data.eventName,
    startsAt: data.startsAt ?? null,
    timezone: data.timezone ?? null,
    djFooter: data.djFooter ?? null,
    title: data.title,
    intro: data.intro,
    questions,
    answers: parseAnswers(questions, data.answers),
    submitted: data.submitted === true,
    locked: data.locked === true,
  }
}

export async function saveAnswers(supabase: SupabaseClient, hash: string, answers: Answers): Promise<PlanWriteResult> {
  const { data, error } = await supabase.rpc('save_questionnaire_answers', { p_hash: hash, p_answers: answers })
  if (error) throw error
  return data as PlanWriteResult
}

export async function submit(supabase: SupabaseClient, hash: string): Promise<PlanWriteResult> {
  const { data, error } = await supabase.rpc('submit_questionnaire', { p_hash: hash })
  if (error) throw error
  return data as PlanWriteResult
}
