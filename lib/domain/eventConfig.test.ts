import { parseBranding } from './branding'
import { describe, it, expect } from 'vitest'
import { buildEventConfig, type EventRow } from './eventConfig'

const row: EventRow = {
  id: 'e1',
  name: 'Wedding',
  join_code: 'SARAHTOM26',
  event_join_codes: [{ code: 'ABC234' }],
  logo_url: 'logo.png',
  dj_user_id: 'dj1',
  spotify_queue_public: true,
  enabled_apps: ['trivia'],
  subtitle: 'Sam and Alex',
  starts_at: '2026-06-01T23:00:00+00:00',
  timezone: 'America/New_York',
  ended_at: null,
  reopened: false,
  branding: {},
}

describe('buildEventConfig', () => {
  it('maps a full row', () => {
    expect(buildEventConfig(row)).toEqual({
      id: 'e1',
      name: 'Wedding',
      joinCode: 'SARAHTOM26',
      originalJoinCode: 'ABC234',
      logoUrl: 'logo.png',
      djUserId: 'dj1',
      spotifyQueuePublic: true,
      enabledApps: ['trivia'],
      subtitle: 'Sam and Alex',
      startsAt: '2026-06-01T23:00:00+00:00',
      timezone: 'America/New_York',
      endedAt: null,
      reopened: false,
      branding: parseBranding({}),
      djFooter: null,
    })
  })

  it('applies fallbacks for missing values and bad branding', () => {
    const config = buildEventConfig({
      ...row,
      logo_url: null,
      spotify_queue_public: null,
      enabled_apps: null,
      subtitle: null,
      starts_at: null,
      timezone: null,
      branding: 'garbage',
    })
    expect(config).toMatchObject({
      logoUrl: null,
      spotifyQueuePublic: false,
      enabledApps: [],
      subtitle: null,
      startsAt: null,
      timezone: null,
      branding: parseBranding({}),
      djFooter: null,
    })
  })

  it("builds the footer from the DJ's profile, unless the event hides it", () => {
    const profile = { businessName: 'Night Shift', logoUrl: null, bookingUrl: null, instagramHandle: null }
    expect(buildEventConfig(row, profile).djFooter).toEqual({ name: 'Night Shift', logoUrl: null, href: null })
    expect(buildEventConfig({ ...row, branding: { showDjFooter: false } }, profile).djFooter).toBeNull()
  })
})
