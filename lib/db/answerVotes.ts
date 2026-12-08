import { createClient } from '@/lib/supabase/serverClient'
import type { Vote } from '@/lib/domain/tableAnswers'

const COLUMNS = 'voter_id, table_id, question_id, choice_index, updated_at'
const PAGE_SIZE = 1000 // PostgREST max_rows; a session can exceed it

type Row = { voter_id: string; table_id: string; question_id: string; choice_index: number; updated_at: string }

function toVote(row: Row): Vote {
  return {
    voterId: row.voter_id,
    tableId: row.table_id,
    questionId: row.question_id,
    choiceIndex: row.choice_index,
    updatedAt: row.updated_at,
  }
}

// false when the question isn't open or the table/choice doesn't fit the session.
export async function castAnswerVote(vote: {
  sessionId: string
  questionId: string
  tableId: string
  voterId: string
  choiceIndex: number
}): Promise<boolean> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('cast_answer_vote', {
    p_session_id: vote.sessionId,
    p_question_id: vote.questionId,
    p_table_id: vote.tableId,
    p_voter_id: vote.voterId,
    p_choice_index: vote.choiceIndex,
  })
  if (error) throw error
  return data === true
}

export async function listVotesForSession(sessionId: string): Promise<Vote[]> {
  const supabase = await createClient()
  const votes: Vote[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('answer_votes')
      .select(COLUMNS)
      .eq('session_id', sessionId)
      .order('question_id')
      .order('voter_id')
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    votes.push(...data.map(toVote))
    if (data.length < PAGE_SIZE) return votes
  }
}

// What one phone needs: its table's votes, and its own wherever it currently sits.
export async function listVotesForPhone(
  sessionId: string,
  questionId: string,
  tableId: string,
  voterId: string
): Promise<Vote[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('answer_votes')
    .select(COLUMNS)
    .eq('session_id', sessionId)
    .eq('question_id', questionId)
    .or(`table_id.eq.${tableId},voter_id.eq.${voterId}`)
  if (error) throw error
  return data.map(toVote)
}

// How many trivia answers (one per phone per question) were given at a table, across
// every session. Deleting the table deletes these (answer_votes cascades).
export async function countVotesForTable(tableId: string): Promise<number> {
  const supabase = await createClient()
  const { count, error } = await supabase
    .from('answer_votes')
    .select('voter_id', { count: 'exact', head: true })
    .eq('table_id', tableId)
  if (error) throw error
  return count ?? 0
}
