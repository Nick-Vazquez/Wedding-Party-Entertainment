import { describe, it, expect, beforeEach } from 'vitest'
import { getSpotifyEnv } from './env'

describe('getSpotifyEnv', () => {
  beforeEach(() => {
    delete process.env.SPOTIFY_CLIENT_ID
    delete process.env.SPOTIFY_CLIENT_SECRET
    delete process.env.SPOTIFY_REDIRECT_URI
  })

  it('throws when any var is missing', () => {
    expect(() => getSpotifyEnv()).toThrow('SPOTIFY_CLIENT_ID')
  })

  it('returns all three values when set', () => {
    process.env.SPOTIFY_CLIENT_ID = 'id'
    process.env.SPOTIFY_CLIENT_SECRET = 'secret'
    process.env.SPOTIFY_REDIRECT_URI = 'https://example.com/callback'
    expect(getSpotifyEnv()).toEqual({
      clientId: 'id',
      clientSecret: 'secret',
      redirectUri: 'https://example.com/callback',
    })
  })
})
