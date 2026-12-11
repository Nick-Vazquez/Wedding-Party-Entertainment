import type { PlaylistExporter, PlaylistResult } from '@/lib/domain/playlistExporter'
import type { SongRef } from '@/lib/domain/songRef'

const API = 'https://api.spotify.com/v1'
const BATCH = 100
// Track IDs come from request data, so only the exact Spotify shape is sent.
const TRACK_ID = /^[A-Za-z0-9]{22}$/

export function spotifyPlaylistExporter(
  // Null means the DJ must reconnect; a throw is a failure on our side.
  getAccessToken: () => Promise<string | null>,
  fetchImpl: typeof fetch = fetch,
): PlaylistExporter {
  return {
    async createPlaylist(name, songs) {
      const uris: string[] = []
      const skipped: SongRef[] = []
      for (const song of songs) {
        const { provider, providerTrackId } = song
        if (provider === 'spotify' && providerTrackId && TRACK_ID.test(providerTrackId)) {
          uris.push(`spotify:track:${providerTrackId}`)
        } else {
          skipped.push(song)
        }
      }
      if (uris.length === 0) return { status: 'ok', url: '', exported: 0, skipped }

      let token: string | null
      try {
        token = await getAccessToken()
      } catch {
        return { status: 'failed' }
      }
      if (!token) return { status: 'reconnect' }

      const post = (path: string, body: object) =>
        fetchImpl(`${API}${path}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
      const failure = ({ status }: Response, incomplete?: true): PlaylistResult => {
        if (status !== 401 && status !== 403) return { status: 'failed' }
        return { status: status === 401 ? 'reconnect' : 'not_allowed', ...(incomplete && { incomplete }) }
      }

      try {
        const created = await post('/me/playlists', { name, public: false })
        if (!created.ok) return failure(created)
        const playlist = await created.json()
        const id: unknown = playlist.id
        const url: unknown = playlist.external_urls?.spotify
        if (typeof id !== 'string' || typeof url !== 'string') return { status: 'failed' }

        // A failed batch leaves the playlist partly filled; the next export makes a new one.
        for (let i = 0; i < uris.length; i += BATCH) {
          const added = await post(`/playlists/${encodeURIComponent(id)}/items`, { uris: uris.slice(i, i + BATCH) })
          if (!added.ok) return failure(added, true)
        }
        return { status: 'ok', url, exported: uris.length, skipped }
      } catch {
        return { status: 'failed' }
      }
    },
  }
}
