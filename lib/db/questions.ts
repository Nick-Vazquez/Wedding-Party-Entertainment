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
