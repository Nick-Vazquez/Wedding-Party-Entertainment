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
    .select('id, order, text, choices, correct_choice_index')
    .eq('event_id', eventId)
    .order('order')

  if (error) throw error
  return data.map((q) => ({
    id: q.id,
    order: q.order,
    text: q.text,
    choices: q.choices as string[],
    correctChoiceIndex: q.correct_choice_index,
  }))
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
