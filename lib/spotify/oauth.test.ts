import { describe, it, expect, beforeEach } from 'vitest'
import { buildAuthorizeUrl, exchangeCodeForTokens, refreshAccessToken } from './oauth'

beforeEach(() => {
  process.env.SPOTIFY_CLIENT_ID = 'id'
  process.env.SPOTIFY_CLIENT_SECRET = 'secret'
  process.env.SPOTIFY_REDIRECT_URI = 'https://example.com/callback'
})

const respond = (body: object) => async () => new Response(JSON.stringify(body))
const tokenBody = { access_token: 'a', refresh_token: 'r', expires_in: 3600 }

describe('buildAuthorizeUrl', () => {
  it('requests playback and private playlist scopes', () => {
    expect(new URL(buildAuthorizeUrl('s')).searchParams.get('scope')).toBe(
      'user-read-playback-state user-modify-playback-state playlist-modify-private',
    )
  })
})

describe('refreshAccessToken rotation', () => {
  it('returns a rotated refresh token', async () => {
    await expect(refreshAccessToken('x', respond(tokenBody))).resolves.toMatchObject({ refreshToken: 'r' })
  })

  it('returns a null refresh token when the response omits it', async () => {
    const body = { access_token: 'a', expires_in: 3600 }
    await expect(refreshAccessToken('x', respond(body))).resolves.toMatchObject({ refreshToken: null })
  })
})

describe.each([
  ['exchangeCodeForTokens', exchangeCodeForTokens],
  ['refreshAccessToken', refreshAccessToken],
])('%s', (_, request) => {
  it('returns the granted scope', async () => {
    await expect(request('x', respond({ ...tokenBody, scope: 'one two' }))).resolves.toMatchObject({ scope: 'one two' })
  })

  it('returns a null scope when the response omits it', async () => {
    await expect(request('x', respond(tokenBody))).resolves.toMatchObject({ scope: null })
  })
})
