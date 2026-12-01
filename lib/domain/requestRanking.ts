export function rankRequests(
  requests: Array<{ id: string; requestedAt: string }>,
  votes: Array<{ requestId: string; tableId: string }>
): Array<{ requestId: string; voteCount: number; rank: number }> {
  const voteCountMap = new Map<string, number>()

  votes.forEach((vote) => {
    voteCountMap.set(vote.requestId, (voteCountMap.get(vote.requestId) ?? 0) + 1)
  })

  const entries = requests.map((request) => ({
    requestId: request.id,
    requestedAt: request.requestedAt,
    voteCount: voteCountMap.get(request.id) ?? 0,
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
