import { createClient } from '@/lib/supabase/serverClient'

export async function upsertAnswer(sessionId: string, questionId: string, tableId: string, choiceIndex: number) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('answers')
    .upsert(
      { session_id: sessionId, question_id: questionId, table_id: tableId, choice_index: choiceIndex },
      { onConflict: 'session_id,question_id,table_id' }
    )
  if (error) throw error
}

export async function listAnswersForSession(sessionId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('answers')
    .select('table_id, question_id, choice_index')
    .eq('session_id', sessionId)

  if (error) throw error
  return data.map((a) => ({ tableId: a.table_id, questionId: a.question_id, choiceIndex: a.choice_index }))
}
