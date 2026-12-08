export type PendingRequest = {
  id: string
  spotifyTrackId: string
  isrc: string | null
  title: string
  artist: string
  albumArtUrl: string | null
  requestedAt: string
  requesterName: string | null
  preEvent: boolean
}

export type RankedRequest = PendingRequest & { voteCount: number; rank: number }

export type Vote = { requestId: string; voterId: string }

// Full rows in rank order.
export function toRankedRequests(requests: PendingRequest[], votes: Vote[]): RankedRequest[] {
  const byId = new Map(requests.map((r) => [r.id, r]))
  return rankRequests(requests, votes).map(({ requestId, voteCount, rank }) => ({
    ...byId.get(requestId)!,
    voteCount,
    rank,
  }))
}

export function rankRequests(
  requests: Array<{ id: string; requestedAt: string }>,
  votes: Vote[]
): Array<{ requestId: string; voteCount: number; rank: number }> {
  const voters = new Map<string, Set<string>>()

  votes.forEach(({ requestId, voterId }) => {
    voters.set(requestId, (voters.get(requestId) ?? new Set()).add(voterId))
  })

  const entries = requests.map((request) => ({
    requestId: request.id,
    requestedAt: request.requestedAt,
    voteCount: voters.get(request.id)?.size ?? 0,
  }))

  const sorted = [...entries].sort(
    (a, b) => b.voteCount - a.voteCount || a.requestedAt.localeCompare(b.requestedAt)
  )

  let rank = 0
  let previousVoteCount: number | null = null
  return sorted.map((entry, index) => {
    if (entry.voteCount !== previousVoteCount) {
      rank = index + 1
      previousVoteCount = entry.voteCount
    }
    return { requestId: entry.requestId, voteCount: entry.voteCount, rank }
  })
}

// Drops one request from an already ranked list and re-ranks the rest the same
// way rankRequests does, so an optimistic accept/reject doesn't leave a rank gap.
export function withoutRequest(requests: RankedRequest[], requestId: string): RankedRequest[] {
  let rank = 0
  let previousVoteCount: number | null = null
  return requests
    .filter((r) => r.id !== requestId)
    .map((r, index) => {
      if (r.voteCount !== previousVoteCount) {
        rank = index + 1
        previousVoteCount = r.voteCount
      }
      return r.rank === rank ? r : { ...r, rank }
    })
}
