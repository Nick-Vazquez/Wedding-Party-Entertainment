import { isTrack, type Track } from './musicCatalog'

export type PlayingTrack = Track & { requesterName: string | null }
export type NowPlaying = { current: PlayingTrack | null; upcoming: PlayingTrack[] }

export interface NowPlayingSource {
  read(): Promise<NowPlaying>
}

const UPCOMING_LIMIT = 3

// `stored` is display_state.now_playing, as written when the DJ picks a track.
export function manualSource(stored: unknown): NowPlayingSource {
  const { track, requesterName } = (stored ?? {}) as { track?: unknown; requesterName?: unknown }
  const current = isTrack(track)
    ? { ...track, requesterName: typeof requesterName === 'string' ? requesterName : null }
    : null
  return { read: async () => ({ current, upcoming: [] }) }
}

type QueueEntry = { id?: string; title?: string; artist?: string; albumArtUrl?: string | null; isrc?: string | null }

function fromQueueEntry(entry: QueueEntry): PlayingTrack {
  return {
    provider: 'spotify',
    providerTrackId: entry.id ?? '',
    title: entry.title ?? '',
    artist: entry.artist ?? '',
    albumArtUrl: entry.albumArtUrl ?? null,
    isrc: entry.isrc ?? null,
    requesterName: null,
  }
}

export function spotifyQueueSource(
  snapshot: { nowPlaying: unknown; queue: unknown } | null
): NowPlayingSource {
  const playing = snapshot?.nowPlaying as QueueEntry | null | undefined
  const queue = (snapshot?.queue ?? []) as QueueEntry[]
  return {
    read: async () =>
      playing
        ? { current: fromQueueEntry(playing), upcoming: queue.slice(0, UPCOMING_LIMIT).map(fromQueueEntry) }
        : { current: null, upcoming: [] },
  }
}
