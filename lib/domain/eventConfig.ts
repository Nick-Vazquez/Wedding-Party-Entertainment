import type { AppKey } from './apps'
import { parseBranding, type Branding } from './branding'
import { buildDjFooter, type DjFooter, type DjProfile } from './djProfile'

export type EventRow = {
  id: string
  name: string
  join_code: string
  event_join_codes: { code: string }[] // oldest first
  logo_url: string | null
  dj_user_id: string
  spotify_queue_public: boolean | null
  enabled_apps: string[] | null
  subtitle: string | null
  starts_at: string | null
  timezone: string | null
  ended_at: string | null
  reopened: boolean
  branding: unknown
}

export type EventConfig = {
  id: string
  name: string
  joinCode: string // current; use it for every link and QR code
  // The event's first code. Pre-A4 device keys only exist under it, so client components take it as eventCode.
  originalJoinCode: string
  logoUrl: string | null
  djUserId: string
  spotifyQueuePublic: boolean
  enabledApps: AppKey[]
  subtitle: string | null
  startsAt: string | null // UTC instant, ISO 8601
  timezone: string | null // IANA name; null exactly when startsAt is
  endedAt: string | null
  reopened: boolean
  branding: Branding
  djFooter: DjFooter | null
}

// The only place event fallbacks live.
export function buildEventConfig(row: EventRow, djProfile: DjProfile | null = null): EventConfig {
  const branding = parseBranding(row.branding)
  return {
    id: row.id,
    name: row.name,
    joinCode: row.join_code,
    originalJoinCode: row.event_join_codes[0]?.code ?? row.join_code,
    logoUrl: row.logo_url ?? null,
    djUserId: row.dj_user_id,
    spotifyQueuePublic: row.spotify_queue_public ?? false,
    enabledApps: (row.enabled_apps ?? []) as AppKey[],
    subtitle: row.subtitle ?? null,
    startsAt: row.starts_at ?? null,
    timezone: row.timezone ?? null,
    endedAt: row.ended_at ?? null,
    reopened: row.reopened ?? false,
    branding,
    djFooter: buildDjFooter(djProfile, branding.showDjFooter),
  }
}
