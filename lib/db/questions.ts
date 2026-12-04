import { createClient } from '@/lib/supabase/serverClient'

export async function createQuestion(
  eventId: string,
  order: number,
  text: string,
  choices: string[],
  correctChoiceIndex: number
) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('questions')
    .insert({ event_id: eventId, order, text, choices, correct_choice_index: correctChoiceIndex })
    .select('id')
    .single()

  if (error) throw error
  return { id: data.id }
}

export async function getCorrectChoiceIndex(questionId: string): Promise<number> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('questions')
    .select('correct_choice_index')
    .eq('id', questionId)
    .single()

  if (error) throw error
  return data.correct_choice_index
}

export async function listQuestionsForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('questions')
    .select('id, order, text, choices, correct_choice_index, revealed_at')
    .eq('event_id', eventId)
    .order('order')

  if (error) throw error
  return data.map((q) => ({
    id: q.id,
    order: q.order,
    text: q.text,
    choices: q.choices as string[],
    correctChoiceIndex: q.correct_choice_index,
    revealedAt: q.revealed_at as string | null,
  }))
}

export async function updateQuestion(
  questionId: string,
  patch: { text: string; choices: string[]; correctChoiceIndex: number }
): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('questions')
    .update({
      text: patch.text,
      choices: patch.choices,
      correct_choice_index: patch.correctChoiceIndex,
    })
    .eq('id', questionId)

  if (error) throw error
}

export async function deleteQuestion(questionId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('questions').delete().eq('id', questionId)

  if (error) throw error
}

// Must stay a SINGLE request. One supabase-js `.update()` per row is one
// PostgREST request each, i.e. one transaction each, and 0011's deferrable
// unique(event_id, "order") constraint only defers the uniqueness check to the
// commit of the same transaction — so a per-row approach fails with a
// duplicate-key violation on any real permutation. 0012's reorder_questions()
// does the whole permutation in one statement inside one transaction.
export async function reorderQuestions(
  eventId: string,
  orderedQuestionIds: string[]
): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('reorder_questions', {
    p_event_id: eventId,
    p_ids: orderedQuestionIds,
  })

  if (error) throw error
}

// M3: the create path used `listQuestionsForEvent(eventId).length` as the new
// row's order, which collides with an existing row whenever the sequence has a
// gap. Derive it from the current maximum instead.
export async function getNextQuestionOrder(eventId: string): Promise<number> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('questions')
    .select('order')
    .eq('event_id', eventId)
    .order('order', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw error
  return data === null ? 0 : data.order + 1
}

// Lets question edit/delete/reorder routes authorize the caller against the
// question's owning event instead of trusting a djUserId supplied in the request
// body. Returns false for an unknown questionId too, so a stale id is rejected
// rather than silently no-op'ing.
//
// M1: also scoped to the eventId from the request path. Without it, a DJ could
// address one of their own questions through a DIFFERENT one of their own
// events' URLs; the delete route then compacted the wrong event's order values,
// since it compacts the path's eventId.
export async function questionBelongsToDj(
  questionId: string,
  djUserId: string,
  eventId: string
): Promise<boolean> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('questions')
    .select('id, events!inner(dj_user_id)')
    .eq('id', questionId)
    .eq('event_id', eventId)
    .eq('events.dj_user_id', djUserId)
    .maybeSingle()
  if (error) throw error
  return data !== null
}

// C1: guest-facing reads (anything serving /play or /display) must never go through
// the base `questions` table, which can expose `correct_choice_index` to anyone who
// queries PostgREST directly with the public anon key. This reads from the
// `questions_public` view instead, which structurally cannot return that column.
export async function listPublicQuestionsForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('questions_public')
    .select('id, order, text, choices, revealed_at')
    .eq('event_id', eventId)
    .order('order')

  if (error) throw error
  return data.map((q) => ({
    id: q.id,
    order: q.order,
    text: q.text,
    choices: q.choices as string[],
    revealedAt: q.revealed_at as string | null,
  }))
}

// Filtered explicitly: a logged-in DJ could otherwise read unrevealed answers too.
export async function listRevealedAnswerKey(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('questions')
    .select('id, correct_choice_index')
    .eq('event_id', eventId)
    .not('revealed_at', 'is', null)
  if (error) throw error
  return new Map(data.map((q) => [q.id as string, q.correct_choice_index as number]))
}
