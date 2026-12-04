import { describe, it, expect } from 'vitest'
import { parseBranding } from './branding'

const defaults = {
  showRequesterNames: false,
  showDjFooter: true,
  phaseOverride: 'auto',
  seatingPublished: false,
  keepRecapPrivate: false,
  preEventRequesterNames: false,
  rotationScenes: ['welcome', 'now_playing'],
  welcomeSeconds: 20,
  nowPlayingSeconds: 20,
  announcementSeconds: 60,
}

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

describe('display settings', () => {
  it('keeps good values and defaults bad ones field by field', () => {
    expect(
      parseBranding({ rotationScenes: ['welcome'], welcomeSeconds: 30, nowPlayingSeconds: 2, announcementSeconds: 'x' })
    ).toEqual({ ...defaults, rotationScenes: ['welcome'], welcomeSeconds: 30 })
    expect(parseBranding({ rotationScenes: [] }).rotationScenes).toEqual(defaults.rotationScenes)
  })
})

describe('guest page settings', () => {
  it('keeps good values and defaults bad ones field by field', () => {
    expect(
      parseBranding({ phaseOverride: 'pre-event', seatingPublished: true, preEventRequesterNames: 'yes' })
    ).toEqual({ ...defaults, phaseOverride: 'pre-event', seatingPublished: true })
    expect(parseBranding({ phaseOverride: 'ended' }).phaseOverride).toBe('auto')
  })
})
