import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getGrantedScopes, getValidAccessToken } from '@/lib/db/djSpotifyTokens'
import { loadSongExportInput } from '@/lib/db/songExport'
import { exportToSpotify } from './exportActions'

vi.mock('@/lib/auth/requireDjOwnedEvent', () => ({ requireDjOwnedEvent: vi.fn() }))
vi.mock('@/lib/db/djSpotifyTokens', () => ({ getGrantedScopes: vi.fn(), getValidAccessToken: vi.fn() }))
vi.mock('@/lib/db/songExport', () => ({ loadSongExportInput: vi.fn() }))

const EVENT_ID = '3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d'
const PLAY = '1'.repeat(22)
const BLOCKED = '2'.repeat(22)

const listed = (list: 'must_play' | 'do_not_play', id: string) => ({
  list,
  position: 0,
  note: null,
  source: 'dj',
  song: { title: list, artist: 'A', isrc: null, provider: 'spotify', providerTrackId: id, albumArtUrl: null },
})

const fetchMock = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('fetch', fetchMock)
  vi.mocked(requireDjOwnedEvent).mockResolvedValue({
    event: { name: 'Sam & Alex' },
    userId: 'session-dj',
    supabase: {},
  } as never)
  vi.mocked(getGrantedScopes).mockResolvedValue(['playlist-modify-private'])
  vi.mocked(getValidAccessToken).mockResolvedValue('token')
  vi.mocked(loadSongExportInput).mockResolvedValue({
    items: [],
    songs: [listed('must_play', PLAY), listed('do_not_play', BLOCKED)],
    requests: [],
  } as never)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('exportToSpotify', () => {
  it('rejects a non-UUID event id before any lookup', async () => {
    await expect(exportToSpotify('nope')).rejects.toThrow('Not found')
    expect(requireDjOwnedEvent).not.toHaveBeenCalled()
  })

  it('asks to reconnect without the playlist scope, without calling Spotify', async () => {
    vi.mocked(getGrantedScopes).mockResolvedValue(['user-read-playback-state'])
    expect(await exportToSpotify(EVENT_ID)).toEqual({ status: 'reconnect' })
    expect(getGrantedScopes).toHaveBeenCalledWith('session-dj')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('asks to reconnect when there is no valid access token', async () => {
    vi.mocked(getValidAccessToken).mockResolvedValue(null)
    expect(await exportToSpotify(EVENT_ID)).toEqual({ status: 'reconnect' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports a failure, not a reconnect, when the token lookup errors', async () => {
    vi.mocked(getValidAccessToken).mockRejectedValue(new Error('db down'))
    expect(await exportToSpotify(EVENT_ID)).toEqual({ status: 'failed' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does nothing when the caller does not own the event', async () => {
    vi.mocked(requireDjOwnedEvent).mockRejectedValue(new Error('NEXT_REDIRECT'))
    await expect(exportToSpotify(EVENT_ID)).rejects.toThrow('NEXT_REDIRECT')
    expect(getGrantedScopes).not.toHaveBeenCalled()
    expect(getValidAccessToken).not.toHaveBeenCalled()
    expect(loadSongExportInput).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('names the playlist after the event and never sends do-not-play songs', async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ id: 'p1', external_urls: { spotify: 'https://open.spotify.com/p1' } }))
      .mockResolvedValueOnce(Response.json({}))

    expect(await exportToSpotify(EVENT_ID)).toMatchObject({ status: 'ok', exported: 1, skipped: [] })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ name: 'Sam & Alex — Run of show', public: false })
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ uris: [`spotify:track:${PLAY}`] })
  })
})
