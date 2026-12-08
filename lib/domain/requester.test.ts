import { describe, it, expect } from 'vitest'
import {
  REQUESTER_NAMES_MODES,
  claimsRequest,
  normalizeRequesterName,
  parseRequesterInput,
  parseRequesterNamesMode,
  requesterNamesMode,
  requesterNamesPatch,
  showsRequesterNames,
} from './requester'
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
  const phases = ['pre-event', 'live', 'ended'] as const
  const shown = (flags: object) => phases.map((p) => showsRequesterNames(parseBranding(flags), p))

  it('follows the merged choice in each phase', () => {
    expect(shown({})).toEqual([false, false, false])
    expect(shown({ showRequesterNames: true })).toEqual([false, true, true])
    expect(shown({ showRequesterNames: true, preEventRequesterNames: true })).toEqual([true, true, true])
  })

  it('hides names everywhere for the legacy before-the-event-only combination', () => {
    expect(shown({ preEventRequesterNames: true })).toEqual([false, false, false])
  })
})

describe('requester names mode', () => {
  it('reads the two flags as one choice', () => {
    const mode = (flags: object) => requesterNamesMode(parseBranding(flags))
    expect(mode({})).toBe('never')
    expect(mode({ showRequesterNames: true })).toBe('during')
    expect(mode({ showRequesterNames: true, preEventRequesterNames: true })).toBe('always')
    expect(mode({ preEventRequesterNames: true })).toBe('never')
  })

  it.each(REQUESTER_NAMES_MODES)('round-trips %s through the patch', (m) => {
    expect(requesterNamesMode(requesterNamesPatch(m))).toBe(m)
  })

  it('parses only the known modes', () => {
    expect(parseRequesterNamesMode('during')).toBe('during')
    expect(parseRequesterNamesMode('sometimes')).toBeNull()
    expect(parseRequesterNamesMode(null)).toBeNull()
  })
})
