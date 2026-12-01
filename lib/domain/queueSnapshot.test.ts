import { describe, it, expect } from 'vitest'
import { mapQueueResponse } from './queueSnapshot'

describe('mapQueueResponse', () => {
  it('maps currently playing and queued tracks', () => {
    const raw = {
      currently_playing: { id: 't1', name: 'Song A', artists: [{ name: 'Artist A' }] },
      queue: [{ id: 't2', name: 'Song B', artists: [{ name: 'Artist B' }] }],
    }
    expect(mapQueueResponse(raw)).toEqual({
      nowPlaying: { id: 't1', title: 'Song A', artist: 'Artist A' },
      queue: [{ id: 't2', title: 'Song B', artist: 'Artist B' }],
    })
  })

  it('returns null nowPlaying and empty queue when nothing is playing', () => {
    expect(mapQueueResponse({ currently_playing: null, queue: [] })).toEqual({ nowPlaying: null, queue: [] })
  })
})
