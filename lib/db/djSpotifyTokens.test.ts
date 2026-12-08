import { describe, it, expect, vi, beforeEach } from 'vitest'

const maybeSingle = vi.fn()
const upsert = vi.fn(async () => ({ error: null }))
const updateEq = vi.fn(async (): Promise<{ error: { message: string } | null }> => ({ error: null }))
const update = vi.fn(() => ({ eq: updateEq }))
vi.mock('@/lib/supabase/serverClient', () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }), upsert, update }),
  }),
}))
const refreshAccessToken = vi.fn()
vi.mock('@/lib/spotify/oauth', () => ({ refreshAccessToken }))

const { saveTokens, getValidAccessToken, getGrantedScopes } = await import('./djSpotifyTokens')

const row = (data: object | null) => maybeSingle.mockResolvedValue({ data, error: null })

beforeEach(() => vi.clearAllMocks())

describe('saveTokens', () => {
  it('stores the granted scope', async () => {
    await saveTokens('dj1', 'a', 'r', '2030-01-01T00:00:00Z', 'one two')
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ dj_user_id: 'dj1', scope: 'one two' }))
  })
})

describe('getValidAccessToken refresh', () => {
  beforeEach(() => {
    row({ access_token: 'old', refresh_token: 'r', expires_at: '2000-01-01T00:00:00Z' })
  })

  it('stores a scope the refresh returns', async () => {
    refreshAccessToken.mockResolvedValue({ accessToken: 'new', expiresAt: 'later', scope: 'one' })
    await expect(getValidAccessToken('dj1')).resolves.toBe('new')
    expect(update).toHaveBeenCalledWith({ access_token: 'new', expires_at: 'later', scope: 'one' })
  })

  it('keeps the stored scope when the refresh omits it', async () => {
    refreshAccessToken.mockResolvedValue({ accessToken: 'new', expiresAt: 'later', scope: null })
    await getValidAccessToken('dj1')
    expect(update).toHaveBeenCalledWith({ access_token: 'new', expires_at: 'later' })
  })

  it('stores a rotated refresh token', async () => {
    refreshAccessToken.mockResolvedValue({ accessToken: 'new', refreshToken: 'r2', expiresAt: 'later', scope: null })
    await getValidAccessToken('dj1')
    expect(update).toHaveBeenCalledWith({ access_token: 'new', expires_at: 'later', refresh_token: 'r2' })
  })

  it('keeps the stored refresh token when the refresh omits it', async () => {
    refreshAccessToken.mockResolvedValue({ accessToken: 'new', refreshToken: null, expiresAt: 'later', scope: null })
    await getValidAccessToken('dj1')
    expect(update).toHaveBeenCalledWith({ access_token: 'new', expires_at: 'later' })
  })

  it('logs a failed save without tokens and still returns the access token', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    refreshAccessToken.mockResolvedValue({ accessToken: 'new', refreshToken: 'r2', expiresAt: 'later', scope: null })
    updateEq.mockResolvedValueOnce({ error: { message: 'row has new r2' } })

    await expect(getValidAccessToken('dj1')).resolves.toBe('new')

    expect(log.mock.calls).toEqual([['Failed to save refreshed Spotify tokens']])
    log.mockRestore()
  })
})

describe('getGrantedScopes', () => {
  it('splits the stored scope', async () => {
    row({ scope: 'one two' })
    await expect(getGrantedScopes('dj1')).resolves.toEqual(['one', 'two'])
  })

  it.each([null, { scope: null }])('is null for %j', async (data) => {
    row(data)
    await expect(getGrantedScopes('dj1')).resolves.toBeNull()
  })
})
