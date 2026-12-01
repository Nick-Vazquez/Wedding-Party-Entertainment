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
  return mapQueueResponse(await response.json())
}
