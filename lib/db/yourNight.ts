import { createClient } from '@/lib/supabase/serverClient'
import { listVotesForSession } from './answerVotes'
import { getGuestByIdForEvent } from './guests'
import { listPublicQuestionsForEvent, listRevealedAnswerKey } from './questions'
import { getSessionForEvent } from './sessions'
import { listTablesForEvent } from './tables'
import type { EventConfig } from '@/lib/domain/eventConfig'
import { computeRevealedLeaderboard } from '@/lib/domain/leaderboard'
import { effectiveTable, isTriviaLive } from '@/lib/domain/seating'
import { computeTableAnswers } from '@/lib/domain/tableAnswers'
import { buildYourNight, type NightPhase, type NightRequest, type NightTrivia } from '@/lib/domain/yourNight'

async function loadTrivia(eventId: string, tables: { id: string; label: string }[]): Promise<NightTrivia> {
  const [session, questions, answerKey] = await Promise.all([
    getSessionForEvent(eventId),
    listPublicQuestionsForEvent(eventId),
    listRevealedAnswerKey(eventId),
  ])
  const answers = session ? computeTableAnswers(await listVotesForSession(session.id)) : []
  const played = answers.some((a) => answerKey.has(a.questionId))
  return {
    running: isTriviaLive(session?.status),
    standings: played
      ? computeRevealedLeaderboard(
          tables,
          questions.map((q) => ({
            id: q.id,
            correctChoiceIndex: answerKey.get(q.id) ?? -1,
            revealed: answerKey.has(q.id),
          })),
          answers
        )
      : [],
  }
}

async function loadRequests(eventId: string): Promise<NightRequest[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .select('id, status, requested_at, requester_guest_id, requester_voter_id, request_votes(voter_id)')
    .eq('event_id', eventId)
    .neq('status', 'rejected')
  if (error) throw error
  return data.map((r) => ({
    id: r.id as string,
    status: r.status as NightRequest['status'],
    requestedAt: r.requested_at as string,
    requesterGuestId: r.requester_guest_id as string | null,
    requesterVoterId: r.requester_voter_id as string | null,
    voterIds: r.request_votes.map((v: { voter_id: string }) => v.voter_id),
  }))
}

export async function loadYourNightLines(
  event: EventConfig,
  phase: NightPhase,
  device: { guestId: string | null; voterId: string | null; tableId: string | null }
) {
  const [tables, guest] = await Promise.all([
    listTablesForEvent(event.id),
    device.guestId ? getGuestByIdForEvent(device.guestId, event.id) : null,
  ])
  const [trivia, requests] = await Promise.all([
    event.enabledApps.includes('trivia') ? loadTrivia(event.id, tables) : null,
    event.enabledApps.includes('song_requests') ? loadRequests(event.id) : null,
  ])

  return buildYourNight(
    {
      guestId: guest?.id ?? null,
      voterId: device.voterId,
      table: effectiveTable(tables, device.tableId, guest?.tableId ?? null),
    },
    phase,
    { seating: { findHref: `/find/${event.joinCode}` }, trivia, requests }
  )
}
