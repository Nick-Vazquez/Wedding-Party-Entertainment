import { describe, it, expect } from 'vitest'
import { parseBranding } from './branding'

describe('parseBranding', () => {
  it('returns defaults for an empty object', () => {
    expect(parseBranding({})).toEqual({})
  })

  it('drops unknown keys', () => {
    expect(parseBranding({ accent: '#fff' })).toEqual({})
  })

  it.each([null, undefined, 'x', 3, [], true])('falls back to defaults for %j', (raw) => {
    expect(parseBranding(raw)).toEqual({})
  })
})
