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
