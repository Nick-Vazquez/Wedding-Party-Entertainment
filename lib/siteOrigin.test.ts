import { describe, it, expect, afterEach, vi } from 'vitest'
import { getSiteOrigin } from './siteOrigin'

describe('getSiteOrigin', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('prefers SITE_URL, then the Vercel production host, then localhost', () => {
    vi.stubEnv('SITE_URL', 'https://events.example.test')
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'app.vercel.test')
    expect(getSiteOrigin().origin).toBe('https://events.example.test')

    vi.stubEnv('SITE_URL', '')
    expect(getSiteOrigin().origin).toBe('https://app.vercel.test')

    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', '')
    vi.stubEnv('PORT', '3101')
    expect(getSiteOrigin().origin).toBe('http://localhost:3101')
  })
})
