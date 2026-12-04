import { describe, it, expect, vi } from 'vitest'
import { searchTracks } from './search'

describe('searchTracks', () => {
  it('includes the response body in the thrown error on a non-ok response', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ error: { status: 503, message: 'Service Unavailable' } }), { status: 503 })
    )

    await expect(searchTracks('thunderstruck', 'token', fetchImpl)).rejects.toThrow(/503/)
    await expect(searchTracks('thunderstruck', 'token', fetchImpl)).rejects.toThrow(/Service Unavailable/)
  })

  it('returns mapped tracks on a successful response', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          tracks: {
            items: [
              { id: 't1', name: 'Thunderstruck', artists: [{ name: 'AC/DC' }], album: { images: [{ url: 'art.jpg' }] } },
            ],
          },
        })
      )
    )

    const result = await searchTracks('thunderstruck', 'token', fetchImpl)
    expect(result).toEqual([
      {
        provider: 'spotify',
        providerTrackId: 't1',
        title: 'Thunderstruck',
        artist: 'AC/DC',
        albumArtUrl: 'art.jpg',
        isrc: null,
      },
    ])
  })

  it('maps ISRC, joins multiple artists and tolerates missing art', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          tracks: {
            items: [
              {
                id: 't2',
                name: 'Under Pressure',
                artists: [{ name: 'Queen' }, { name: 'David Bowie' }],
                album: { images: [] },
                external_ids: { isrc: 'GBUM71029604' },
              },
            ],
          },
        })
      )
    )

    const [track] = await searchTracks('under pressure', 'token', fetchImpl)
    expect(track).toMatchObject({ artist: 'Queen, David Bowie', albumArtUrl: null, isrc: 'GBUM71029604' })
  })
})
