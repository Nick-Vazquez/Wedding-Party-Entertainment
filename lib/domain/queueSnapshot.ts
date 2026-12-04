type SpotifyTrack = {
  id: string
  name: string
  // Absent on podcast episodes and some local files, so this is optional on
  // purpose — the real API does not guarantee it.
  artists?: Array<{ name: string }>
  album?: { images?: Array<{ url: string }> }
  external_ids?: { isrc?: string }
}

export type SnapshotTrack = {
  id: string
  title: string
  artist: string
  albumArtUrl: string | null
  isrc: string | null
}

function mapTrack(track: SpotifyTrack): SnapshotTrack {
  return {
    id: track.id,
    title: track.name,
    artist: track.artists?.[0]?.name ?? '',
    albumArtUrl: track.album?.images?.[0]?.url ?? null,
    isrc: track.external_ids?.isrc ?? null,
  }
}

export function mapQueueResponse(raw: unknown): { nowPlaying: SnapshotTrack | null; queue: SnapshotTrack[] } {
  const data = (raw ?? {}) as { currently_playing?: SpotifyTrack | null; queue?: SpotifyTrack[] | null }
  return {
    nowPlaying: data.currently_playing ? mapTrack(data.currently_playing) : null,
    queue: (data.queue ?? []).map(mapTrack),
  }
}
