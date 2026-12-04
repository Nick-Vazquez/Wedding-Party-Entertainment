export type CachedGuest = { guestId: string; guestName: string }
export type ResolvedCachedGuest = { state: 'absent' } | { state: 'found'; guest: CachedGuest }

// Shared across every page that reads/writes a guest's identity for an event
// (table finder, event landing page) so a guest linked on one page is
// recognized on the other. Normalized to the same upper-cased form
// getEventByJoinCode resolves to, so /find/test01 and /find/TEST01 (or
// /event/test01) share one cache entry.
export function guestIdStorageKey(eventCode: string) {
  return `guestId:${eventCode.toUpperCase()}`
}

// Separate key for a freeform name a guest typed without linking to a known
// guest record — personalization only, not tied to a real guest row.
export function guestNameStorageKey(eventCode: string) {
  return `guestName:${eventCode.toUpperCase()}`
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
}

// Pure parse of the `guestId:${eventCode}` localStorage value. Isolated from
// FindClient so corrupted/malformed localStorage content (device storage
// edited by hand, a previous schema version, etc.) can be exercised in a unit
// test rather than only discovered when it blanks a guest's page at a wedding.
export function resolveCachedGuest(raw: string | null): ResolvedCachedGuest {
  if (raw === null) return { state: 'absent' }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { state: 'absent' }
  }

  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    typeof (parsed as Record<string, unknown>).guestId === 'string' &&
    typeof (parsed as Record<string, unknown>).guestName === 'string'
  ) {
    return { state: 'found', guest: parsed as CachedGuest }
  }

  return { state: 'absent' }
}
