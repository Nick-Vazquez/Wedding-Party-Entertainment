import { createClient } from '@/lib/supabase/serverClient'
import { getEventByJoinCode } from './eventsByJoinCode'
import { getDisplayState } from './displayState'
import { listPublicQuestionsForEvent } from './questions'
import { listTablesForEvent } from './tables'
import { listVotesForSession } from './answerVotes'
import { listRequesterNames } from './songRequests'
import { computeTableAnswers } from '@/lib/domain/tableAnswers'
import { computeRevealedLeaderboard } from '@/lib/domain/leaderboard'
import { manualSource, spotifyQueueSource, type NowPlaying } from '@/lib/domain/nowPlaying'
import type { NowPlayingSourceName } from '@/lib/domain/display'

async function getLatestSession(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('sessions')
    .select('id, status, current_question_id, finished_at')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data
}

// Filtered explicitly: a DJ logged in on the display laptop could otherwise read every answer.
async function getRevealedAnswerKey(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('questions')
    .select('id, correct_choice_index')
    .eq('event_id', eventId)
    .not('revealed_at', 'is', null)
  if (error) throw error
  return new Map(data.map((q) => [q.id as string, q.correct_choice_index as number]))
}

async function readSpotifySnapshot(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('spotify_queue_snapshot')
    .select('now_playing, queue')
    .eq('event_id', eventId)
    .maybeSingle()
  if (error) throw error
  return data && { nowPlaying: data.now_playing, queue: data.queue }
}

async function loadNowPlaying(
  eventId: string,
  source: NowPlayingSourceName,
  stored: unknown,
  showRequesterNames: boolean
): Promise<NowPlaying> {
  const provider =
    source === 'spotify' ? spotifyQueueSource(await readSpotifySnapshot(eventId)) : manualSource(stored)
  const { current, upcoming } = await provider.read()
  const tracks = current ? [current, ...upcoming] : []

  const names =
    showRequesterNames && source === 'spotify' && tracks.length
      ? await listRequesterNames(eventId, tracks.map((t) => t.providerTrackId))
      : null
  for (const track of tracks) {
    track.requesterName = showRequesterNames ? (names?.get(track.providerTrackId) ?? track.requesterName) : null
  }
  return { current, upcoming }
}

// Everything the big screen shows, in one read. Never writes.
export async function loadDisplaySnapshot(joinCode: string) {
  const event = await getEventByJoinCode(joinCode)
  if (!event) return null

  const [state, session, questions, tables] = await Promise.all([
    getDisplayState(event.id),
    getLatestSession(event.id),
    listPublicQuestionsForEvent(event.id),
    listTablesForEvent(event.id),
  ])
  const [answerKey, votes, nowPlaying] = await Promise.all([
    getRevealedAnswerKey(event.id),
    session ? listVotesForSession(session.id) : [],
    loadNowPlaying(event.id, state.source, state.nowPlaying, event.branding.showRequesterNames),
  ])

  const answers = computeTableAnswers(votes)
  const question = questions.find((q) => q.id === session?.current_question_id) ?? null

  return {
    serverNow: Date.now(),
    event: {
      id: event.id,
      joinCode: joinCode.toUpperCase(),
      name: event.name,
      subtitle: event.subtitle,
      logoUrl: event.logoUrl,
    },
    branding: event.branding,
    djFooter: event.djFooter,
    state: {
      scene: state.scene,
      announcement: state.announcement,
      announcementUntil: state.announcementUntil,
    },
    nowPlaying,
    session: session && {
      id: session.id as string,
      status: session.status as string,
      finishedAt: session.finished_at as string | null,
      revealedAt: question?.revealedAt ?? null,
    },
    question: question && {
      text: question.text,
      // Only once the session says so: an earlier run may have revealed it already.
      correctChoiceIndex: session?.status === 'revealed' ? (answerKey.get(question.id) ?? null) : null,
    },
    tally: tables.map((t) => ({
      label: t.label,
      hasAnswered: answers.some((a) => a.tableId === t.id && a.questionId === question?.id),
    })),
    leaderboard: computeRevealedLeaderboard(
      tables,
      questions.map((q) => ({
        id: q.id,
        correctChoiceIndex: answerKey.get(q.id) ?? -1,
        revealed: answerKey.has(q.id),
      })),
      answers
    ),
  }
}

export type DisplaySnapshot = NonNullable<Awaited<ReturnType<typeof loadDisplaySnapshot>>>
