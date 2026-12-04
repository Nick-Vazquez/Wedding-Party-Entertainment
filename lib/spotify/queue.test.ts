import { describe, it, expect } from 'vitest'
import { readQueue } from './queue'

function fakeResponse({ status, body }: { status: number; body: string }) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  } as unknown as Response
}

describe('readQueue', () => {
  it('maps a normal queue response', async () => {
    const fetchImpl = async () =>
      fakeResponse({
        status: 200,
        body: JSON.stringify({
          currently_playing: { id: 't1', name: 'Song A', artists: [{ name: 'Artist A' }] },
          queue: [{ id: 't2', name: 'Song B', artists: [{ name: 'Artist B' }] }],
        }),
      })

    await expect(readQueue('token', fetchImpl as unknown as typeof fetch)).resolves.toEqual({
      nowPlaying: { id: 't1', title: 'Song A', artist: 'Artist A', albumArtUrl: null, isrc: null },
      queue: [{ id: 't2', title: 'Song B', artist: 'Artist B', albumArtUrl: null, isrc: null }],
    })
  })

  it('treats 204 No Content (no active device) as an empty snapshot', async () => {
    const fetchImpl = async () => fakeResponse({ status: 204, body: '' })
    await expect(readQueue('token', fetchImpl as unknown as typeof fetch)).resolves.toEqual({
      nowPlaying: null,
      queue: [],
    })
  })

  it('treats a 200 with an empty body as an empty snapshot', async () => {
    const fetchImpl = async () => fakeResponse({ status: 200, body: '' })
    await expect(readQueue('token', fetchImpl as unknown as typeof fetch)).resolves.toEqual({
      nowPlaying: null,
      queue: [],
    })
  })

  it('throws on a non-ok response', async () => {
    const fetchImpl = async () => fakeResponse({ status: 401, body: '' })
    await expect(readQueue('token', fetchImpl as unknown as typeof fetch)).rejects.toThrow('401')
  })
})
