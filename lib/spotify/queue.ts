export async function pushToQueue(accessToken: string, spotifyTrackId: string, fetchImpl: typeof fetch = fetch) {
  const url = `https://api.spotify.com/v1/me/player/queue?uri=spotify:track:${spotifyTrackId}`
  const response = await fetchImpl(url, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } })
  if (response.status === 404) throw new Error('NO_ACTIVE_DEVICE: no active Spotify playback device')
  if (!response.ok) throw new Error(`Spotify queue push failed: ${response.status}`)
}
