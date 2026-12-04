import type { AppKey } from './apps'
import { parseBranding, type Branding } from './branding'
import { buildDjFooter, type DjFooter, type DjProfile } from './djProfile'

export type EventRow = {
  id: string
  name: string
  logo_url: string | null
  dj_user_id: string
  spotify_queue_public: boolean | null
  enabled_apps: string[] | null
  subtitle: string | null
  starts_at: string | null
  timezone: string | null
  branding: unknown
}

export type EventConfig = {
  id: string
  name: string
  logoUrl: string | null
  djUserId: string
  spotifyQueuePublic: boolean
  enabledApps: AppKey[]
  subtitle: string | null
  startsAt: string | null // UTC instant, ISO 8601
  timezone: string | null // IANA name; null exactly when startsAt is
  branding: Branding
  djFooter: DjFooter | null
}

// The only place event fallbacks live.
export function buildEventConfig(row: EventRow, djProfile: DjProfile | null = null): EventConfig {
  const branding = parseBranding(row.branding)
  return {
    id: row.id,
    name: row.name,
    logoUrl: row.logo_url ?? null,
    djUserId: row.dj_user_id,
    spotifyQueuePublic: row.spotify_queue_public ?? false,
    enabledApps: (row.enabled_apps ?? []) as AppKey[],
    subtitle: row.subtitle ?? null,
    startsAt: row.starts_at ?? null,
    timezone: row.timezone ?? null,
    branding,
    djFooter: buildDjFooter(djProfile, branding.showDjFooter),
  }
}
