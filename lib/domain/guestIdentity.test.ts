import { describe, it, expect } from 'vitest'
import { resolveCachedGuest, getInitials } from './guestIdentity'

describe('resolveCachedGuest', () => {
  it('returns found for a valid cached guest', () => {
    const raw = JSON.stringify({ guestId: 'abc-123', guestName: 'Jamie' })
    expect(resolveCachedGuest(raw)).toEqual({
      state: 'found',
      guest: { guestId: 'abc-123', guestName: 'Jamie' },
    })
  })

  it('returns absent when no key is present', () => {
    expect(resolveCachedGuest(null)).toEqual({ state: 'absent' })
  })

  it('returns absent for corrupted JSON instead of throwing', () => {
    expect(resolveCachedGuest('{not valid json')).toEqual({ state: 'absent' })
  })

  it('returns absent for valid JSON with the wrong shape', () => {
    expect(resolveCachedGuest('{}')).toEqual({ state: 'absent' })
    expect(resolveCachedGuest(JSON.stringify({ foo: 'bar' }))).toEqual({ state: 'absent' })
  })
})

describe('getInitials', () => {
  it('takes the first letter of the first two words', () => {
    expect(getInitials('Jamie Rivera')).toBe('JR')
  })

  it('takes one letter for a single-word name', () => {
    expect(getInitials('Jamie')).toBe('J')
  })

  it('ignores extra whitespace between words', () => {
    expect(getInitials('  Jamie   Rivera  ')).toBe('JR')
  })

  it('returns empty string for an empty name', () => {
    expect(getInitials('')).toBe('')
  })
})
