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

export async function advanceSessionInDb(sessionId: string, eventId: string) {
  const supabase = await createClient()
  const questions = await listQuestionsForEvent(eventId)

  const { data: session, error: fetchError } = await supabase
    .from('sessions')
    .select('current_question_id')
    .eq('id', sessionId)
    .single()
  if (fetchError) throw fetchError

  const next = advanceSession(questions, session.current_question_id)

  const { error: updateError } = await supabase
    .from('sessions')
    .update({ status: next.status, current_question_id: next.currentQuestionId })
    .eq('id', sessionId)
  if (updateError) throw updateError
}

export async function revealCurrentAnswer(sessionId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('sessions').update({ status: 'revealed' }).eq('id', sessionId)
  if (error) throw error
}

// Guards the public correct-answer endpoint: a question's answer key must never be
// readable until some session has actually revealed it as its current question.
// Without this check, the unauthenticated GET route would just be the Task 7/9 leak
// moved one hop over — anyone could request any question's correctChoiceIndex by id
// (ids are already visible in the display/play page payloads) before it airs.
export async function isQuestionCurrentlyRevealed(questionId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('sessions')
    .select('id')
    .eq('current_question_id', questionId)
    .eq('status', 'revealed')
    .limit(1)
    .maybeSingle()

  if (error) throw error
  return data !== null
}
