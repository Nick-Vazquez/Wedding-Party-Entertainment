import { mapQueueResponse } from '@/lib/domain/queueSnapshot'

export async function pushToQueue(accessToken: string, spotifyTrackId: string, fetchImpl: typeof fetch = fetch) {
  const url = `https://api.spotify.com/v1/me/player/queue?uri=spotify:track:${spotifyTrackId}`
  const response = await fetchImpl(url, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } })
  if (response.status === 404) throw new Error('NO_ACTIVE_DEVICE: no active Spotify playback device')
  if (!response.ok) throw new Error(`Spotify queue push failed: ${response.status}`)
}

export async function readQueue(accessToken: string, fetchImpl: typeof fetch = fetch) {
  const response = await fetchImpl('https://api.spotify.com/v1/me/player/queue', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) throw new Error(`Spotify queue read failed: ${response.status}`)

  // Spotify answers 204 No Content when there is no active device, and in practice
  // can answer 200 with an empty body. Either way there is nothing to parse, and an
  // empty queue is the correct snapshot — not a poll failure.
  if (response.status === 204) return mapQueueResponse({ currently_playing: null, queue: [] })

  const body = await response.text()
  if (!body.trim()) return mapQueueResponse({ currently_playing: null, queue: [] })

  try {
    return mapQueueResponse(JSON.parse(body))
  } catch {
    return mapQueueResponse({ currently_playing: null, queue: [] })
  }
}
