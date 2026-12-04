import { createClient } from '@/lib/supabase/serverClient'
import { listVotesForSession } from './answerVotes'
import { listPublicQuestionsForEvent, listRevealedAnswerKey } from './questions'
import { getSessionForEvent } from './sessions'
import { listTablesForEvent } from './tables'
import { buildRecap } from '@/lib/domain/recap'
import { computeTableAnswers } from '@/lib/domain/tableAnswers'

async function listRecapRequests(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .select('id, spotify_track_id, title, artist, requested_at, requester_name, status, request_votes(voter_id)')
    .eq('event_id', eventId)
    .neq('status', 'rejected')
  if (error) throw error
  return data.map((r) => ({
    id: r.id as string,
    spotifyTrackId: r.spotify_track_id as string,
    title: r.title as string,
    artist: r.artist as string,
    requestedAt: r.requested_at as string,
    requesterName: r.requester_name as string | null,
    played: r.status === 'played',
    voterIds: r.request_votes.map((v: { voter_id: string }) => v.voter_id),
  }))
}

export async function loadRecap(eventId: string, showRequesterNames: boolean) {
  const [session, questions, answerKey, tables, requests] = await Promise.all([
    getSessionForEvent(eventId),
    listPublicQuestionsForEvent(eventId),
    listRevealedAnswerKey(eventId),
    listTablesForEvent(eventId),
    listRecapRequests(eventId),
  ])
  const votes = session ? await listVotesForSession(session.id) : []

  return buildRecap({
    tables,
    questions: questions.map((q) => ({
      id: q.id,
      correctChoiceIndex: answerKey.get(q.id) ?? -1,
      revealed: answerKey.has(q.id),
    })),
    answers: computeTableAnswers(votes),
    requests,
    showRequesterNames,
  })
}
