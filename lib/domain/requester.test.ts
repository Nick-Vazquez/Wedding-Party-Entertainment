import { describe, it, expect } from 'vitest'
import { claimsRequest, normalizeRequesterName, parseRequesterInput, showsRequesterNames } from './requester'
import { parseBranding } from './branding'

const guestId = '3f2b8c1a-9d4e-4f6a-8b2c-1e5d7a9c0b3f'

describe('normalizeRequesterName', () => {
  it('trims', () => {
    expect(normalizeRequesterName('  Sarah ')).toBe('Sarah')
  })

  it('caps at 40 characters without splitting an emoji', () => {
    expect(normalizeRequesterName('a'.repeat(50))).toBe('a'.repeat(40))
    expect(normalizeRequesterName('a'.repeat(39) + '🎉🎉')).toBe('a'.repeat(39) + '🎉')
  })

  it.each(['', '   ', null, undefined, 3])('is null for %j', (raw) => {
    expect(normalizeRequesterName(raw)).toBeNull()
  })
})

describe('parseRequesterInput', () => {
  it('reads a guest ID or a freeform name', () => {
    expect(parseRequesterInput({ guestId })).toEqual({ guestId })
    expect(parseRequesterInput({ name: ' Sam ' })).toEqual({ name: 'Sam' })
  })

  it.each([undefined, null, 'Sam', {}, { name: ' ' }, { guestId: 'nope' }, { guestId: 'nope', name: 'Sam' }])(
    'is anonymous for %j',
    (raw) => {
      expect(parseRequesterInput(raw)).toBeNull()
    }
  )
})

describe('claimsRequest', () => {
  const sam = { guestId: null, name: 'Sam' }

  it('lets a named requester claim an anonymous request', () => {
    expect(claimsRequest(null, sam)).toBe(true)
  })

  it('keeps the first requester', () => {
    expect(claimsRequest('Sarah', sam)).toBe(false)
  })

  it('does nothing for an anonymous re-request', () => {
    expect(claimsRequest(null, null)).toBe(false)
  })
})

describe('showsRequesterNames', () => {
  it('uses each phase’s own toggle', () => {
    const liveOnly = parseBranding({ showRequesterNames: true })
    const preOnly = parseBranding({ preEventRequesterNames: true })
    expect([showsRequesterNames(liveOnly, 'live'), showsRequesterNames(liveOnly, 'pre-event')]).toEqual([true, false])
    expect([showsRequesterNames(preOnly, 'live'), showsRequesterNames(preOnly, 'pre-event')]).toEqual([false, true])
  })
})
