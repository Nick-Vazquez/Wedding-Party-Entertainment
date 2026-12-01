import { createClient } from '@/lib/supabase/serverClient'
import { listQuestionsForEvent } from '@/lib/db/questions'
import { advanceSession } from '@/lib/domain/session'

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

export async function advanceSessionInDb(sessionId: string, eventId: string) {
  const supabase = await createClient()
  const questions = await listQuestionsForEvent(eventId)

  const { data: session, error: fetchError } = await supabase
    .from('sessions')
    .select('current_question_id, status')
    .eq('id', sessionId)
    .single()
  if (fetchError) throw fetchError

  const next = advanceSession(questions, session.current_question_id, session.status)

  // I5: a Supabase update that matches zero rows under RLS (e.g. an expired DJ
  // session cookie, or someone else's sessionId) returns no error — just zero rows
  // affected. Request the updated row back and treat "nothing came back" as a
  // failure so the API route can report it instead of silently no-opping.
  const { data: updated, error: updateError } = await supabase
    .from('sessions')
    .update({ status: next.status, current_question_id: next.currentQuestionId })
    .eq('id', sessionId)
    .select('id')
  if (updateError) throw updateError
  if (!updated || updated.length === 0) {
    throw new Error('Session not found or you do not have permission to update it')
  }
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

  // I3: persist the reveal on the question itself (not just the session's transient
  // status) so a display/guest page that loads or reloads later can still recover
  // which questions have already been revealed.
  const { error: questionError } = await supabase
    .from('questions')
    .update({ revealed_at: new Date().toISOString() })
    .eq('id', session.current_question_id)
  if (questionError) throw questionError
}

// Guards the public correct-answer endpoint: a question's answer key must never be
// readable until it has actually been revealed. Checks the persisted revealed_at
// flag on the question itself (I3) rather than "is this some session's current
// question right now" (C1) — this is also what the RLS policy on `questions`
// enforces, so this check and the database read it gates agree by construction.
export async function isQuestionCurrentlyRevealed(questionId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('questions')
    .select('revealed_at')
    .eq('id', questionId)
    .maybeSingle()

  if (error) throw error
  return data?.revealed_at != null
}
