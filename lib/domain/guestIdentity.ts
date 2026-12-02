export type CachedGuest = { guestId: string; guestName: string }
export type ResolvedCachedGuest = { state: 'absent' } | { state: 'found'; guest: CachedGuest }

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
