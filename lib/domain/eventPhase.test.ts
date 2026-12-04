import { describe, it, expect } from 'vitest'
import { ENDS_AFTER_MS, LIVE_LEAD_MS, resolvePhase as resolve, type PhaseInput } from './eventPhase'

const resolvePhase = (input: Pick<PhaseInput, 'startsAt' | 'override' | 'now'> & Partial<PhaseInput>) =>
  resolve({ endedAt: null, reopened: false, ...input })

const startsAt = '2026-06-01T18:00:00Z'
const liveAt = Date.parse(startsAt) - LIVE_LEAD_MS
const endsAt = Date.parse(startsAt) + ENDS_AFTER_MS

describe('resolvePhase', () => {
  it('goes live exactly 2 hours before the start, and says when', () => {
    expect(resolvePhase({ startsAt, override: 'auto', now: liveAt - 1 })).toEqual({ phase: 'pre-event', changesAt: liveAt })
    expect(resolvePhase({ startsAt, override: 'auto', now: liveAt })).toEqual({ phase: 'live', changesAt: endsAt })
    expect(new Date(liveAt).toISOString()).toBe('2026-06-01T16:00:00.000Z')
  })

  it('ends 12 hours after the start, whatever the override', () => {
    for (const override of ['auto', 'pre-event', 'live'] as const) {
      expect(resolvePhase({ startsAt, override, now: endsAt - 1 }).changesAt).toBe(endsAt)
      expect(resolvePhase({ startsAt, override, now: endsAt })).toEqual({ phase: 'ended', changesAt: null })
    }
  })

  it('is ended once ended by hand, even before the start or with no start', () => {
    const endedAt = '2026-01-01T00:00:00Z'
    for (const start of [startsAt, null]) {
      expect(resolvePhase({ startsAt: start, override: 'live', now: 0, endedAt })).toEqual({ phase: 'ended', changesAt: null })
    }
    expect(resolvePhase({ startsAt, override: 'auto', now: liveAt, endedAt, reopened: true }).phase).toBe('ended')
  })

  it('has no safety net once reopened', () => {
    expect(resolvePhase({ startsAt, override: 'auto', now: endsAt + 1, reopened: true })).toEqual({ phase: 'live', changesAt: null })
  })

  it('is live with no start time', () => {
    expect(resolvePhase({ startsAt: null, override: 'auto', now: 0 })).toEqual({ phase: 'live', changesAt: null })
  })

  it.each([
    ['pre-event', startsAt, liveAt + 1, endsAt],
    ['pre-event', null, 0, null],
    ['live', startsAt, liveAt - 1, endsAt],
  ] as const)('lets the %s override win until the end', (override, start, now, changesAt) => {
    expect(resolvePhase({ startsAt: start, override, now })).toEqual({ phase: override, changesAt })
  })
})
