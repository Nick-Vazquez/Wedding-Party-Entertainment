import { describe, it, expect } from 'vitest'
import { LIVE_LEAD_MS, resolvePhase } from './eventPhase'

const startsAt = '2026-06-01T18:00:00Z'
const liveAt = Date.parse(startsAt) - LIVE_LEAD_MS

describe('resolvePhase', () => {
  it('goes live exactly 2 hours before the start, and says when', () => {
    expect(resolvePhase({ startsAt, override: 'auto', now: liveAt - 1 })).toEqual({ phase: 'pre-event', changesAt: liveAt })
    expect(resolvePhase({ startsAt, override: 'auto', now: liveAt })).toEqual({ phase: 'live', changesAt: null })
    expect(new Date(liveAt).toISOString()).toBe('2026-06-01T16:00:00.000Z')
  })

  it('stays live after the start', () => {
    expect(resolvePhase({ startsAt, override: 'auto', now: Date.parse(startsAt) + 86_400_000 }).phase).toBe('live')
  })

  it('is live with no start time', () => {
    expect(resolvePhase({ startsAt: null, override: 'auto', now: 0 })).toEqual({ phase: 'live', changesAt: null })
  })

  it.each([
    ['pre-event', startsAt, liveAt + 1],
    ['pre-event', null, 0],
    ['live', startsAt, liveAt - 1],
  ] as const)('lets the %s override win, with no timed change', (override, start, now) => {
    expect(resolvePhase({ startsAt: start, override, now })).toEqual({ phase: override, changesAt: null })
  })
})
