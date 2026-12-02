import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getAppToken, __clearCache } from './appToken'

beforeEach(() => {
  process.env.SPOTIFY_CLIENT_ID = 'id'
  process.env.SPOTIFY_CLIENT_SECRET = 'secret'
  process.env.SPOTIFY_REDIRECT_URI = 'https://example.com/callback'
})

describe('getAppToken', () => {
  beforeEach(() => {
    __clearCache()
  })
  it('fetches a token and caches it until expiry', async () => {
    let callCount = 0
    const fetchImpl = vi.fn(async () => {
      callCount += 1
      return new Response(JSON.stringify({ access_token: `token-${callCount}`, expires_in: 3600 }))
    })
    let currentTime = 0
    const now = () => currentTime

    const first = await getAppToken({ fetchImpl, now })
    currentTime += 1000 // 1 second later, well within the 3600s expiry
    const second = await getAppToken({ fetchImpl, now })

    expect(first).toBe('token-1')
    expect(second).toBe('token-1')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('refetches once the cached token has expired', async () => {
    let callCount = 0
    const fetchImpl = vi.fn(async () => {
      callCount += 1
      return new Response(JSON.stringify({ access_token: `token-${callCount}`, expires_in: 3600 }))
    })
    let currentTime = 0
    const now = () => currentTime

    await getAppToken({ fetchImpl, now })
    currentTime += 3600 * 1000 + 1
    const second = await getAppToken({ fetchImpl, now })

    expect(second).toBe('token-2')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('includes the response body in the thrown error on a non-ok response', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ error: 'server_error', error_description: 'upstream dependency unavailable' }), {
        status: 503,
      })
    )

    await expect(getAppToken({ fetchImpl })).rejects.toThrow(/503/)
    await expect(getAppToken({ fetchImpl })).rejects.toThrow(/upstream dependency unavailable/)
  })
})
