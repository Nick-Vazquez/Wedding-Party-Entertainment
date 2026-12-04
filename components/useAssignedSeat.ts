'use client'

import { useEffect, useState } from 'react'

// The DJ-assigned table for a linked guest, read fresh on each mount.
// undefined while loading; null when unlinked, unseated or the lookup fails
// (a failed lookup must not block play).
export function useAssignedSeat(eventCode: string, guestId: string | null): string | null | undefined {
  const [seat, setSeat] = useState<{ guestId: string; tableId: string | null } | null>(null)

  useEffect(() => {
    if (!guestId) return
    let cancelled = false
    fetch(`/api/guests/${encodeURIComponent(guestId)}?eventCode=${encodeURIComponent(eventCode)}`)
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null)
      .then((data) => {
        if (!cancelled) setSeat({ guestId, tableId: data?.tableId ?? null })
      })
    return () => {
      cancelled = true
    }
  }, [eventCode, guestId])

  if (!guestId) return null
  return seat?.guestId === guestId ? seat.tableId : undefined
}
