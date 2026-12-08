import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { PlaylistResult } from '@/lib/domain/playlistExporter'
import { Result } from './SpotifyExportButton'

vi.mock('./exportActions', () => ({ exportToSpotify: vi.fn() }))

const render = (result: PlaylistResult) =>
  renderToStaticMarkup(<Result result={result} />).replaceAll('&#x27;', "'")

const ok = (url: string): PlaylistResult => ({ status: 'ok', url, exported: 2, skipped: [] })
const INCOMPLETE = 'An incomplete playlist may have been left in Spotify'

describe('export result', () => {
  it('links to an https playlist', () => {
    expect(render(ok('https://open.spotify.com/playlist/p1'))).toContain('href="https://open.spotify.com/playlist/p1"')
  })

  it.each(['http://open.spotify.com/p1', 'javascript:alert(1)'])('does not link to %s', (url) => {
    const html = render(ok(url))
    expect(html).toContain('Playlist created with 2 songs.')
    expect(html).not.toContain('<a ')
  })

  it('explains a refused account and offers a reconnect', () => {
    const html = render({ status: 'not_allowed' })
    expect(html).toContain(
      "Spotify refused this account. It may need to be added to the app's allowed users. If it already is, reconnect Spotify and try again.",
    )
    expect(html).toContain('href="/dj/spotify/connect"')
    expect(html).not.toContain(INCOMPLETE)
  })

  it.each(['reconnect', 'not_allowed'] as const)('warns of an incomplete playlist on %s', (status) => {
    const html = render({ status, incomplete: true })
    expect(html).toContain(INCOMPLETE)
    expect(html).toContain('href="/dj/spotify/connect"')
  })

  it('does not warn when no playlist was created', () => {
    expect(render({ status: 'reconnect' })).not.toContain(INCOMPLETE)
  })
})
