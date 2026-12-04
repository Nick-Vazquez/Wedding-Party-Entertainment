import { computeRevealedLeaderboard } from './leaderboard'
import { rankRequests } from './requestRanking'

export type RecapRequest = {
  id: string
  spotifyTrackId: string
  title: string
  artist: string
  requestedAt: string
  requesterName: string | null
  played: boolean
  voterIds: string[]
}

export type RecapInput = {
  tables: { id: string; label: string }[]
  questions: { id: string; correctChoiceIndex: number; revealed: boolean }[]
  answers: { tableId: string; questionId: string; choiceIndex: number }[]
  requests: RecapRequest[] // rejected ones excluded
  showRequesterNames: boolean
}

// An empty section is an empty list or null.
export function buildRecap({ tables, questions, answers, requests, showRequesterNames }: RecapInput) {
  const revealed = new Set(questions.filter((q) => q.revealed).map((q) => q.id))
  const triviaPlayed = answers.some((a) => revealed.has(a.questionId))

  const song = ({ title, artist, requesterName }: RecapRequest) => ({
    title,
    artist,
    requesterName: showRequesterNames ? requesterName : null,
  })

  // Reverse order, so a track requested twice keeps its first request.
  const played = new Map(
    requests
      .filter((r) => r.played)
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
      .map((r) => [r.spotifyTrackId, r])
  )

  const votes = requests.flatMap((r) => r.voterIds.map((voterId) => ({ requestId: r.id, voterId })))
  const top = rankRequests(requests, votes)[0]

  return {
    standings: triviaPlayed ? computeRevealedLeaderboard(tables, questions, answers) : [],
    played: [...played.values()].sort((a, b) => a.requestedAt.localeCompare(b.requestedAt)).map(song),
    mostVoted: top?.voteCount
      ? { ...song(requests.find((r) => r.id === top.requestId)!), voteCount: top.voteCount }
      : null,
  }
}
