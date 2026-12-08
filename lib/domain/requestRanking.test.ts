import { describe, it, expect } from 'vitest'
import { rankRequests, toRankedRequests, withoutRequest } from './requestRanking'

const requests = [
  { id: 'r1', requestedAt: '2026-11-30T20:00:00Z' },
  { id: 'r2', requestedAt: '2026-11-30T20:01:00Z' },
  { id: 'r3', requestedAt: '2026-11-30T20:02:00Z' },
]

describe('rankRequests', () => {
  it('ranks by vote count, descending', () => {
    const votes = [
      { requestId: 'r1', voterId: 'v1' },
      { requestId: 'r1', voterId: 'v2' },
      { requestId: 'r2', voterId: 'v1' },
    ]
    const result = rankRequests(requests, votes)
    expect(result[0]).toEqual({ requestId: 'r1', voteCount: 2, rank: 1 })
    expect(result[1]).toEqual({ requestId: 'r2', voteCount: 1, rank: 2 })
  })

  it('gives tied requests the same rank, ordered by request time as a stable tiebreak', () => {
    const votes = [
      { requestId: 'r2', voterId: 'v1' },
      { requestId: 'r1', voterId: 'v1' },
    ]
    const result = rankRequests(requests, votes)
    expect(result[0]).toEqual({ requestId: 'r1', voteCount: 1, rank: 1 })
    expect(result[1]).toEqual({ requestId: 'r2', voteCount: 1, rank: 1 })
    expect(result[2]).toEqual({ requestId: 'r3', voteCount: 0, rank: 3 })
  })

  it('returns every request at rank 1 with zero votes when there are none yet', () => {
    const result = rankRequests(requests, [])
    expect(result.every((r) => r.voteCount === 0 && r.rank === 1)).toBe(true)
  })

  it('counts each voter once per request', () => {
    const vote = { requestId: 'r1', voterId: 'v1' }
    expect(rankRequests(requests, [vote, vote])[0].voteCount).toBe(1)
  })
})

describe('withoutRequest', () => {
  const pending = requests.map((r) => ({
    ...r,
    spotifyTrackId: `t-${r.id}`,
    isrc: null,
    title: r.id,
    artist: 'A',
    albumArtUrl: null,
    requesterName: null,
    preEvent: false,
  }))
  const votes = [
    { requestId: 'r1', voterId: 'v1' },
    { requestId: 'r1', voterId: 'v2' },
    { requestId: 'r2', voterId: 'v1' },
    { requestId: 'r3', voterId: 'v1' },
  ]
  const ranked = toRankedRequests(pending, votes)
  const ranks = (list: { id: string; rank: number }[]) => list.map(({ id, rank }) => [id, rank])

  it('re-ranks the rest so removing the leader leaves no gap', () => {
    expect(ranks(ranked)).toEqual([['r1', 1], ['r2', 2], ['r3', 2]])
    expect(ranks(withoutRequest(ranked, 'r1'))).toEqual([['r2', 1], ['r3', 1]])
  })

  it('matches ranking the remaining requests from scratch', () => {
    const remaining = toRankedRequests(
      pending.filter((r) => r.id !== 'r2'),
      votes.filter((v) => v.requestId !== 'r2')
    )
    expect(withoutRequest(ranked, 'r2')).toEqual(remaining)
  })

  it('returns the list unchanged for an unknown id', () => {
    expect(withoutRequest(ranked, 'nope')).toEqual(ranked)
  })
})
