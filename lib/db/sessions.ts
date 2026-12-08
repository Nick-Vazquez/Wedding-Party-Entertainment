import { createClient } from '@/lib/supabase/serverClient'
import { listQuestionsForEvent } from '@/lib/db/questions'
import { goTo, primaryStep, type SessionState, type SessionStatus, type Transition } from '@/lib/domain/session'

export async function getOrCreateSession(eventId: string) {
  const supabase = await createClient()
  const { data: existing, error: fetchError } = await supabase
    .from('sessions')
    .select('id, status, current_question_id')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (fetchError) throw fetchError
  if (existing) return { id: existing.id, status: existing.status, currentQuestionId: existing.current_question_id }

  const { data: created, error: createError } = await supabase
    .from('sessions')
    .insert({ event_id: eventId, status: 'pending' })
    .select('id, status, current_question_id')
    .single()

  if (createError) throw createError
  return { id: created.id, status: created.status, currentQuestionId: created.current_question_id }
}

// C3: read-only counterpart to getOrCreateSession for anonymous guest-facing pages.
// /play and /display must never attempt the INSERT path — the "dj manages own
// sessions" RLS policy is owner-scoped, so an anonymous visitor hitting a brand-new
// event (table QR codes are typically scanned before the DJ opens session control)
// would get an RLS-denied 500 instead of a friendly "waiting for the DJ" state.
export async function getSessionForEvent(
  eventId: string
): Promise<{ id: string; status: string; currentQuestionId: string | null } | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('sessions')
    .select('id, status, current_question_id')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return { id: data.id, status: data.status, currentQuestionId: data.current_question_id }
}

// Thrown with the HTTP status the route should answer with.
export class SessionActionError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

type Client = Awaited<ReturnType<typeof createClient>>

// Everything is read from the database: the client only says which action it wants.
async function loadSessionForStep(supabase: Client, sessionId: string) {
  const { data: session, error } = await supabase
    .from('sessions')
    .select('event_id, current_question_id, status')
    .eq('id', sessionId)
    .maybeSingle()
  if (error) throw error
  if (!session) throw new SessionActionError(404, 'Session not found')

  const questions = await listQuestionsForEvent(session.event_id)
  return {
    state: {
      status: session.status as SessionStatus,
      currentQuestionId: session.current_question_id as string | null,
    },
    questions: questions.map((q) => ({
      id: q.id,
      order: q.order,
      revealed: q.revealedAt !== null,
    })),
  }
}

async function applyTransition(supabase: Client, sessionId: string, from: SessionState, to: Transition) {
  // I5: a zero-row update (RLS: not the owner) returns no error, so ask for the row
  // back. The from-state guard also turns a double tap or a second host tab into a
  // conflict instead of a double step.
  const update = supabase
    .from('sessions')
    .update({ status: to.status, current_question_id: to.currentQuestionId })
    .eq('id', sessionId)
    .eq('status', from.status)
  const guarded =
    from.currentQuestionId === null
      ? update.is('current_question_id', null)
      : update.eq('current_question_id', from.currentQuestionId)
  const { data: updated, error } = await guarded.select('id')
  if (error) throw error
  if (!updated || updated.length === 0) {
    throw new SessionActionError(409, 'The session changed, or you do not have permission to update it')
  }

  // The session left 'running' first, so cast_answer_vote's row lock keeps late votes out.
  if (to.reveal && to.currentQuestionId) await markRevealed(supabase, to.currentQuestionId)
}

async function markRevealed(supabase: Client, questionId: string) {
  // I3: persist the reveal on the question itself so a page that loads later knows.
  const { data, error } = await supabase
    .from('questions')
    .update({ revealed_at: new Date().toISOString() })
    .eq('id', questionId)
    .select('id')
  if (error) throw error
  if (!data || data.length === 0) throw new SessionActionError(409, 'Could not record the reveal')
}

/** The primary button (D1): start, reveal, next or finish, decided from the database. */
export async function stepSessionInDb(sessionId: string) {
  const supabase = await createClient()
  const { state, questions } = await loadSessionForStep(supabase, sessionId)
  const next = primaryStep(questions, state)
  if (!next)
    throw new SessionActionError(409, state.status === 'finished' ? 'Trivia has finished' : 'No questions to start')
  await applyTransition(supabase, sessionId, state, next)
  return { status: next.status, currentQuestionId: next.currentQuestionId }
}

/** Previous, Skip and the question list (D2). The target must belong to the session's event (I5). */
export async function goToQuestionInDb(sessionId: string, questionId: string) {
  const supabase = await createClient()
  const { state, questions } = await loadSessionForStep(supabase, sessionId)
  const next = goTo(questions, questionId)
  if (!next) throw new SessionActionError(400, 'That question is not part of this event')
  await applyTransition(supabase, sessionId, state, next)
  return { status: next.status, currentQuestionId: next.currentQuestionId }
}

export async function revealCurrentAnswer(sessionId: string) {
  const supabase = await createClient()
  const { data: session, error: fetchError } = await supabase
    .from('sessions')
    .select('current_question_id')
    .eq('id', sessionId)
    .single()
  if (fetchError) throw fetchError
  if (!session.current_question_id) {
    throw new Error('Session has no current question to reveal')
  }

  const { data: updatedSession, error: sessionError } = await supabase
    .from('sessions')
    .update({ status: 'revealed' })
    .eq('id', sessionId)
    .select('id')
  if (sessionError) throw sessionError
  if (!updatedSession || updatedSession.length === 0) {
    throw new Error('Session not found or you do not have permission to update it')
  }

  await markRevealed(supabase, session.current_question_id)
}

// Guards the public correct-answer endpoint: a question's answer key must never be
// readable until it has actually been revealed. Checks the persisted revealed_at
// flag on the question itself (I3) rather than "is this some session's current
// question right now" (C1) — this is also what the RLS policy on `questions`
// enforces, so this check and the database read it gates agree by construction.
export async function isQuestionCurrentlyRevealed(questionId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('questions').select('revealed_at').eq('id', questionId).maybeSingle()

  if (error) throw error
  return data?.revealed_at != null
}
