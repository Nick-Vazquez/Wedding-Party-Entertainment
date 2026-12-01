type SpotifyTrack = {
  id: string
  name: string
  artists: Array<{ name: string }>
}

type MappedTrack = { id: string; title: string; artist: string }

function mapTrack(track: SpotifyTrack): MappedTrack {
  return { id: track.id, title: track.name, artist: track.artists[0].name }
}

export function mapQueueResponse(raw: unknown): { nowPlaying: MappedTrack | null; queue: MappedTrack[] } {
  const data = raw as { currently_playing: SpotifyTrack | null; queue: SpotifyTrack[] }
  return {
    nowPlaying: data.currently_playing ? mapTrack(data.currently_playing) : null,
    queue: data.queue.map(mapTrack),
  }
}
