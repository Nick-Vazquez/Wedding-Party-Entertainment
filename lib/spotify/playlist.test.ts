import { describe, it, expect, vi } from 'vitest'
import { hasPlaylistScope } from '@/lib/domain/playlistExporter'
import { freeTextSong, type SongRef } from '@/lib/domain/songRef'
import { spotifyPlaylistExporter } from './playlist'

const trackId = (n: number) => String(n).padStart(22, 'a')

const song = (n: number, over: Partial<SongRef> = {}): SongRef => ({
  title: `Song ${n}`,
  artist: 'Artist',
  isrc: null,
  provider: 'spotify',
  providerTrackId: trackId(n),
  albumArtUrl: null,
  ...over,
})

const created = () =>
  new Response(JSON.stringify({ id: 'pl1', external_urls: { spotify: 'https://open.spotify.com/playlist/pl1' } }), {
    status: 201,
  })
const added = () => new Response(JSON.stringify({ snapshot_id: 's' }), { status: 201 })

// Answers each call with the next response, then keeps answering "added".
function stubFetch(...responses: Response[]) {
  return vi.fn<typeof fetch>(async () => responses.shift() ?? added())
}

const token = async (): Promise<string | null> => 'tok'
const call = (fetchImpl: ReturnType<typeof stubFetch>, i: number) => {
  const [url, init] = fetchImpl.mock.calls[i]
  return { url, method: init?.method, headers: init?.headers, body: JSON.parse(init?.body as string) }
}

describe('spotifyPlaylistExporter', () => {
  it('creates a private playlist and adds the songs to it', async () => {
    const fetchImpl = stubFetch(created())

    const result = await spotifyPlaylistExporter(token, fetchImpl).createPlaylist('Night', [song(1)])

    expect(result).toEqual({ status: 'ok', url: 'https://open.spotify.com/playlist/pl1', exported: 1, skipped: [] })
    expect(call(fetchImpl, 0)).toEqual({
      url: 'https://api.spotify.com/v1/me/playlists',
      method: 'POST',
      headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' },
      body: { name: 'Night', public: false },
    })
    expect(call(fetchImpl, 1)).toMatchObject({
      url: 'https://api.spotify.com/v1/playlists/pl1/items',
      method: 'POST',
      body: { uris: [`spotify:track:${trackId(1)}`] },
    })
  })

  it('adds 150 songs in order, 100 then 50', async () => {
    const fetchImpl = stubFetch(created())
    const songs = Array.from({ length: 150 }, (_, i) => song(i))

    const result = await spotifyPlaylistExporter(token, fetchImpl).createPlaylist('Night', songs)

    expect(result).toMatchObject({ status: 'ok', exported: 150 })
    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(call(fetchImpl, 1).body.uris).toHaveLength(100)
    expect(call(fetchImpl, 2).body.uris).toHaveLength(50)
    expect([...call(fetchImpl, 1).body.uris, ...call(fetchImpl, 2).body.uris]).toEqual(
      songs.map((s) => `spotify:track:${s.providerTrackId}`),
    )
  })

  it('skips songs without a well-formed Spotify track ID', async () => {
    const unsendable = [
      freeTextSong('Free', 'Text'),
      song(2, { provider: 'apple' }),
      song(3, { providerTrackId: null }),
      song(4, { providerTrackId: 'short' }),
      song(5, { providerTrackId: `${trackId(5)}x` }),
      song(6, { providerTrackId: 'spotify:track:abcdefgh' }),
    ]
    const fetchImpl = stubFetch(created())

    const result = await spotifyPlaylistExporter(token, fetchImpl).createPlaylist('Night', [song(1), ...unsendable])

    expect(result).toMatchObject({ status: 'ok', exported: 1, skipped: unsendable })
    expect(call(fetchImpl, 1).body.uris).toEqual([`spotify:track:${trackId(1)}`])
  })

  it('creates nothing when no song can be sent', async () => {
    const fetchImpl = stubFetch()
    const getToken = vi.fn(token)
    const songs = [freeTextSong('Free', 'Text')]

    const result = await spotifyPlaylistExporter(getToken, fetchImpl).createPlaylist('Night', songs)

    expect(result).toEqual({ status: 'ok', url: '', exported: 0, skipped: songs })
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(getToken).not.toHaveBeenCalled()
  })

  it.each([
    [401, 'reconnect'],
    [403, 'not_allowed'],
    [429, 'failed'],
    [500, 'failed'],
  ])('maps a %i on create to %s', async (status, expected) => {
    const exporter = spotifyPlaylistExporter(token, stubFetch(new Response('', { status })))
    await expect(exporter.createPlaylist('Night', [song(1)])).resolves.toEqual({ status: expected })
  })

  it.each([
    [401, { status: 'reconnect', incomplete: true }],
    [403, { status: 'not_allowed', incomplete: true }],
    [429, { status: 'failed' }],
    [500, { status: 'failed' }],
  ])('maps a %i after the playlist was created to %o', async (status, expected) => {
    const exporter = spotifyPlaylistExporter(token, stubFetch(created(), new Response('', { status })))
    await expect(exporter.createPlaylist('Night', [song(1)])).resolves.toEqual(expected)
  })

  it('stops adding after a failed batch', async () => {
    const fetchImpl = stubFetch(created(), new Response('', { status: 500 }))
    const songs = Array.from({ length: 150 }, (_, i) => song(i))

    await spotifyPlaylistExporter(token, fetchImpl).createPlaylist('Night', songs)

    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('asks to reconnect when there is no access token', async () => {
    const fetchImpl = stubFetch()
    const exporter = spotifyPlaylistExporter(async () => null, fetchImpl)

    await expect(exporter.createPlaylist('Night', [song(1)])).resolves.toEqual({ status: 'reconnect' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('fails when the token lookup throws', async () => {
    const fetchImpl = stubFetch()
    const exporter = spotifyPlaylistExporter(async () => {
      throw new Error('db down')
    }, fetchImpl)

    await expect(exporter.createPlaylist('Night', [song(1)])).resolves.toEqual({ status: 'failed' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('fails on a network error or an unreadable create response', async () => {
    const offline = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed')
    })
    for (const fetchImpl of [offline, stubFetch(new Response('{}', { status: 201 }))]) {
      const exporter = spotifyPlaylistExporter(token, fetchImpl)
      await expect(exporter.createPlaylist('Night', [song(1)])).resolves.toEqual({ status: 'failed' })
    }
  })
})

describe('hasPlaylistScope', () => {
  it('requires playlist-modify-private', () => {
    expect(hasPlaylistScope(null)).toBe(false)
    expect(hasPlaylistScope(['user-read-playback-state'])).toBe(false)
    expect(hasPlaylistScope(['playlist-modify-private'])).toBe(true)
  })
})
