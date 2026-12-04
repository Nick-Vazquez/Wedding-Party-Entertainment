import { describe, it, expect } from 'vitest'
import { mapQueueResponse } from './queueSnapshot'

describe('mapQueueResponse', () => {
  it('maps currently playing and queued tracks', () => {
    const raw = {
      currently_playing: { id: 't1', name: 'Song A', artists: [{ name: 'Artist A' }] },
      queue: [{ id: 't2', name: 'Song B', artists: [{ name: 'Artist B' }] }],
    }
    expect(mapQueueResponse(raw)).toEqual({
      nowPlaying: { id: 't1', title: 'Song A', artist: 'Artist A', albumArtUrl: null, isrc: null },
      queue: [{ id: 't2', title: 'Song B', artist: 'Artist B', albumArtUrl: null, isrc: null }],
    })
  })

  it('keeps album art and ISRC', () => {
    const raw = {
      currently_playing: { id: 't1', name: 'A', album: { images: [{ url: 'art.jpg' }] }, external_ids: { isrc: 'US1' } },
    }
    expect(mapQueueResponse(raw).nowPlaying).toMatchObject({ albumArtUrl: 'art.jpg', isrc: 'US1' })
  })

  it('returns null nowPlaying and empty queue when nothing is playing', () => {
    expect(mapQueueResponse({ currently_playing: null, queue: [] })).toEqual({ nowPlaying: null, queue: [] })
  })

  it('defaults artist to empty string when the item has no artists (podcast episode, local file)', () => {
    const raw = {
      currently_playing: { id: 'e1', name: 'Episode 12' },
      queue: [{ id: 'e2', name: 'Episode 13', artists: [] }],
    }
    expect(mapQueueResponse(raw)).toEqual({
      nowPlaying: { id: 'e1', title: 'Episode 12', artist: '', albumArtUrl: null, isrc: null },
      queue: [{ id: 'e2', title: 'Episode 13', artist: '', albumArtUrl: null, isrc: null }],
    })
  })

  it('tolerates a missing queue array', () => {
    expect(mapQueueResponse({ currently_playing: null })).toEqual({ nowPlaying: null, queue: [] })
  })
})
