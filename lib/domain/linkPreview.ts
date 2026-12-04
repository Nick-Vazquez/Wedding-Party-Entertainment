import { createHash } from 'node:crypto'
import type { EventConfig } from './eventConfig'
import type { EventPhase } from './eventPhase'

// `recap` is the public recap's card; `names` shows logo and names only (private recap).
export type CardVariant = 'invite' | 'recap' | 'names'

export function cardVariant(phase: EventPhase, keepRecapPrivate: boolean): CardVariant {
  if (phase !== 'ended') return 'invite'
  return keepRecapPrivate ? 'names' : 'recap'
}

// Everything drawn on the card. Anything added to the card belongs here, so the hash covers it.
export type CardFields = {
  variant: CardVariant
  name: string
  logoUrl: string | null
  startsAt: string | null
  timezone: string | null
  djName: string | null
}

// Flattens an event into the card's fields, for both the card and its URL's version.
export function toCardFields(
  event: Pick<EventConfig, 'name' | 'logoUrl' | 'startsAt' | 'timezone' | 'djFooter'>,
  variant: CardVariant
): CardFields {
  const { name, logoUrl, startsAt, timezone, djFooter } = event
  if (variant === 'names') return { variant, name, logoUrl, startsAt: null, timezone: null, djName: null }
  return { variant, name, logoUrl, startsAt, timezone, djName: djFooter?.name ?? null }
}

// Bump when the card's design changes: successful cards are cached as immutable.
const CARD_VERSION = 1

export function cardHash({ variant, name, logoUrl, startsAt, timezone, djName }: CardFields): string {
  return createHash('sha256')
    .update(JSON.stringify([CARD_VERSION, variant, name, logoUrl, startsAt, timezone, djName]))
    .digest('hex')
    .slice(0, 12)
}

function format(startsAt: string | null, timezone: string | null, options: Intl.DateTimeFormatOptions) {
  if (!startsAt || !timezone) return null
  try {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: timezone }).format(new Date(startsAt))
  } catch {
    return null // bad instant or zone
  }
}

export function formatEventDate(startsAt: string | null, timezone: string | null): string | null {
  return format(startsAt, timezone, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
}

export function formatEventTime(startsAt: string | null, timezone: string | null): string | null {
  return format(startsAt, timezone, { hour: 'numeric', minute: '2-digit' })
}

export function previewDescription(event: {
  subtitle: string | null
  startsAt: string | null
  timezone: string | null
}): string | null {
  const parts = [event.subtitle?.trim(), formatEventDate(event.startsAt, event.timezone)]
  return parts.filter(Boolean).join(' · ') || null
}
