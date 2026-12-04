import { describe, it, expect } from 'vitest'
import { parseBranding } from './branding'

const defaults = { showRequesterNames: false, showDjFooter: true }

describe('parseBranding', () => {
  it('returns defaults for an empty object', () => {
    expect(parseBranding({})).toEqual(defaults)
  })

  it('reads showRequesterNames, defaulting a bad value to off', () => {
    expect(parseBranding({ showRequesterNames: true })).toEqual({ ...defaults, showRequesterNames: true })
    expect(parseBranding({ showRequesterNames: 'yes' })).toEqual(defaults)
  })

  it('drops unknown keys', () => {
    expect(parseBranding({ accent: '#fff' })).toEqual(defaults)
  })

  it.each([null, undefined, 'x', 3, [], true])('falls back to defaults for %j', (raw) => {
    expect(parseBranding(raw)).toEqual(defaults)
  })
})

describe('showDjFooter', () => {
  it('defaults to on, including for a bad value, and can be turned off', () => {
    expect(parseBranding({}).showDjFooter).toBe(true)
    expect(parseBranding({ showDjFooter: 'no' }).showDjFooter).toBe(true)
    expect(parseBranding({ showDjFooter: false }).showDjFooter).toBe(false)
  })
})
