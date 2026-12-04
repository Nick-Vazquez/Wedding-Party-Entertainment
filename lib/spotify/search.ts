import type { Track } from '@/lib/domain/musicCatalog'

type SpotifySearchItem = {
  id: string
  name: string
  artists: { name: string }[]
  album: { images: { url: string }[] }
  external_ids?: { isrc?: string }
}

export async function searchTracks(
  query: string,
  accessToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<Track[]> {
  const url = `https://api.spotify.com/v1/search?type=track&limit=10&q=${encodeURIComponent(query)}`
  const response = await fetchImpl(url, { headers: { Authorization: `Bearer ${accessToken}` } })
  if (!response.ok) {
    const bodyText = await response.text().catch(() => '<unreadable body>')
    console.error(`Spotify search failed: ${response.status} ${response.statusText}`, {
      url,
      headers: Object.fromEntries(response.headers.entries()),
      body: bodyText,
    })
    throw new Error(`Spotify search failed: ${response.status} ${response.statusText} - ${bodyText}`)
  }
  const body = await response.json()
  return (body.tracks.items as SpotifySearchItem[]).map((track) => ({
    provider: 'spotify',
    providerTrackId: track.id,
    title: track.name,
    artist: track.artists.map((a) => a.name).join(', '),
    albumArtUrl: track.album.images[0]?.url ?? null,
    isrc: track.external_ids?.isrc ?? null,
  }))
}
