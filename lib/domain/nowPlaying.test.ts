import { describe, it, expect } from 'vitest'
import { manualSource, spotifyQueueSource } from './nowPlaying'

const track = {
  provider: 'spotify' as const,
  providerTrackId: 't1',
  title: 'Song',
  artist: 'Artist',
  albumArtUrl: 'art.jpg',
  isrc: null,
}
const queued = (id: string) => ({ id, title: id, artist: 'A' })

describe('manualSource', () => {
  it('returns the stored track with no upcoming tracks', async () => {
    expect(await manualSource({ track, requesterName: 'Sam' }).read()).toEqual({
      current: { ...track, requesterName: 'Sam' },
      upcoming: [],
    })
  })

  it('treats missing or malformed content as nothing playing', async () => {
    for (const stored of [null, 'x', { track: { title: 'only' } }]) {
      expect(await manualSource(stored).read()).toEqual({ current: null, upcoming: [] })
    }
  })
})

describe('spotifyQueueSource', () => {
  it('maps the snapshot to neutral tracks and keeps the next 3', async () => {
    const source = spotifyQueueSource({
      nowPlaying: { id: 'now', title: 'Now', artist: 'A', albumArtUrl: 'a.jpg', isrc: 'US1' },
      queue: [queued('1'), queued('2'), queued('3'), queued('4')],
    })
    const { current, upcoming } = await source.read()
    expect(current).toEqual({
      provider: 'spotify',
      providerTrackId: 'now',
      title: 'Now',
      artist: 'A',
      albumArtUrl: 'a.jpg',
      isrc: 'US1',
      requesterName: null,
    })
    expect(upcoming.map((t) => t.providerTrackId)).toEqual(['1', '2', '3'])
    expect(upcoming[0]).toMatchObject({ albumArtUrl: null, isrc: null })
  })

  it('is empty without a snapshot or a current track', async () => {
    for (const snapshot of [null, { nowPlaying: null, queue: [] }]) {
      expect(await spotifyQueueSource(snapshot).read()).toEqual({ current: null, upcoming: [] })
    }
  })
})
