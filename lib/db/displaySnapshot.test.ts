import { describe, it, expect, vi, beforeEach } from 'vitest'

// The latest session row, as getLatestSession reads it.
let session: {
  id: string
  status: string
  current_question_id: string | null
  finished_at: string | null
} | null
vi.mock('@/lib/supabase/serverClient', () => ({
  createClient: async () => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: async () => ({ data: session, error: null }),
    }
    return { from: () => chain }
  },
}))
vi.mock('./eventsByJoinCode', () => ({
  getEventByJoinCode: async () => ({
    id: 'e1',
    joinCode: 'ABC234',
    name: 'Night',
    subtitle: null,
    logoUrl: null,
    startsAt: null,
    endedAt: null,
    reopened: false,
    branding: { showRequesterNames: false, phaseOverride: null },
    djFooter: null,
  }),
}))
vi.mock('./displayState', () => ({
  getDisplayState: async () => ({
    scene: null,
    announcement: null,
    announcementUntil: null,
    source: 'manual',
    nowPlaying: null,
  }),
}))
vi.mock('./questions', () => ({
  listPublicQuestionsForEvent: async () => [
    {
      id: 'q1',
      order: 0,
      text: 'Which band?',
      choices: ['A', 'B'],
      revealedAt: null,
    },
  ],
  // An earlier run revealed q1, so the key is readable even while it runs again.
  listRevealedAnswerKey: async () => new Map([['q1', 1]]),
}))
vi.mock('./tables', () => ({
  listTablesForEvent: async () => [
    { id: 't1', label: 'Table 1' },
    { id: 't2', label: 'Table 2' },
  ],
}))
vi.mock('./answerVotes', () => ({
  listVotesForSession: async () => [
    {
      voterId: 'v1',
      tableId: 't1',
      questionId: 'q1',
      choiceIndex: 1,
      updatedAt: '2026-12-08T00:00:00Z',
    },
    {
      voterId: 'v2',
      tableId: 't2',
      questionId: 'q1',
      choiceIndex: 0,
      updatedAt: '2026-12-08T00:00:00Z',
    },
  ],
}))
vi.mock('./songRequests', () => ({
  listRequesterNames: async () => new Map(),
}))
vi.mock('@/lib/guestPhase', () => ({
  currentPhase: () => ({ phase: 'live', now: 0 }),
}))

const { loadDisplaySnapshot } = await import('./displaySnapshot')

describe('loadDisplaySnapshot tally', () => {
  beforeEach(() => {
    session = {
      id: 's1',
      status: 'running',
      current_question_id: 'q1',
      finished_at: null,
    }
  })

  it('sends no correctness while the question is running', async () => {
    const snapshot = await loadDisplaySnapshot('ABC234')
    expect(snapshot?.question?.correctChoiceIndex).toBeNull()
    expect(snapshot?.tally.total).toBe(2)
    expect(snapshot?.tally.answered).toEqual([
      { label: 'Table 1', avatar: '1', correct: null },
      { label: 'Table 2', avatar: '2', correct: null },
    ])
  })

  it('marks each answered table once revealed', async () => {
    session!.status = 'revealed'
    const snapshot = await loadDisplaySnapshot('ABC234')
    expect(snapshot?.tally.answered.map((t) => t.correct)).toEqual([true, false])
  })
})
