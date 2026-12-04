import { describe, it, expect } from 'vitest'
import { buildRecap, type RecapInput, type RecapRequest } from './recap'

const request = (id: string, extra: Partial<RecapRequest> = {}): RecapRequest => ({
  id,
  spotifyTrackId: id,
  title: `song ${id}`,
  artist: 'A',
  requestedAt: `2026-01-01T00:00:0${id}Z`,
  requesterName: 'Ellen',
  played: false,
  voterIds: [],
  ...extra,
})

const input: RecapInput = {
  tables: [
    { id: 't1', label: 'Table 1' },
    { id: 't2', label: 'Table 2' },
  ],
  questions: [{ id: 'q1', correctChoiceIndex: 1, revealed: true }],
  answers: [{ tableId: 't2', questionId: 'q1', choiceIndex: 1 }],
  requests: [],
  showRequesterNames: true,
}

describe('buildRecap', () => {
  it('ranks the final standings', () => {
    expect(buildRecap(input).standings.map((r) => [r.label, r.correctCount])).toEqual([
      ['Table 2', 1],
      ['Table 1', 0],
    ])
  })

  it.each([
    ['nothing was revealed', { questions: [{ id: 'q1', correctChoiceIndex: -1, revealed: false }] }],
    ['nobody answered', { answers: [] }],
  ])('has no standings when %s', (_, patch) => {
    expect(buildRecap({ ...input, ...patch }).standings).toEqual([])
  })

  it('lists played songs once each, in request order', () => {
    const requests = [
      request('3', { played: true }),
      request('1', { played: true }),
      request('2'),
      request('4', { played: true, spotifyTrackId: '1' }),
    ]
    expect(buildRecap({ ...input, requests }).played.map((r) => r.title)).toEqual(['song 1', 'song 3'])
  })

  it('picks the most-voted request, the earlier one on a tie', () => {
    const requests = [
      request('1', { voterIds: ['a'] }),
      request('3', { voterIds: ['a', 'b'] }),
      request('2', { voterIds: ['a', 'b'] }),
    ]
    expect(buildRecap({ ...input, requests }).mostVoted).toMatchObject({ title: 'song 2', voteCount: 2 })
  })

  it('has no most-voted request without votes', () => {
    expect(buildRecap({ ...input, requests: [request('1')] }).mostVoted).toBeNull()
  })

  it('strips requester names unless shown', () => {
    const requests = [request('1', { played: true, voterIds: ['a'] })]
    const shown = buildRecap({ ...input, requests })
    expect([shown.played[0].requesterName, shown.mostVoted?.requesterName]).toEqual(['Ellen', 'Ellen'])
    const hidden = buildRecap({ ...input, requests, showRequesterNames: false })
    expect(JSON.stringify(hidden)).not.toContain('Ellen')
  })
})
