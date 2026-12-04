'use client'

import { useEffect, useState } from 'react'

// Spotify is only polled from the DJ's own pages. Returns true when the DJ must reconnect.
export function useSpotifyQueuePoll(eventId: string, djUserId: string, enabled: boolean): boolean {
  const [needsReconnect, setNeedsReconnect] = useState(false)

  useEffect(() => {
    if (!enabled) return

    const interval = setInterval(async () => {
      try {
        const response = await fetch(`/api/dj/${eventId}/queue-snapshot`, {
          method: 'POST',
          body: JSON.stringify({ djUserId }),
        })
        if (response.ok) return setNeedsReconnect(false)
        const body = await response.json().catch(() => ({}))
        if (body.error === 'RECONNECT_SPOTIFY') setNeedsReconnect(true)
        else console.error('Queue snapshot poll failed', response.status)
      } catch (err) {
        console.error('Queue snapshot poll failed', err)
      }
    }, 3000)

    return () => clearInterval(interval)
  }, [eventId, djUserId, enabled])

  return enabled && needsReconnect
}
