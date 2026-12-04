import { describe, it, expect } from 'vitest'
import { parseBranding } from './branding'

const defaults = { showRequesterNames: false }

describe('parseBranding', () => {
  it('returns defaults for an empty object', () => {
    expect(parseBranding({})).toEqual(defaults)
  })

  it('reads showRequesterNames, defaulting a bad value to off', () => {
    expect(parseBranding({ showRequesterNames: true })).toEqual({ showRequesterNames: true })
    expect(parseBranding({ showRequesterNames: 'yes' })).toEqual(defaults)
  })

  it('drops unknown keys', () => {
    expect(parseBranding({ accent: '#fff' })).toEqual(defaults)
  })

  it.each([null, undefined, 'x', 3, [], true])('falls back to defaults for %j', (raw) => {
    expect(parseBranding(raw)).toEqual(defaults)
  })
})
