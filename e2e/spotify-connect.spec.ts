import { test, expect } from './helpers/fixtures'
import { loginAsDj } from './helpers/djLogin'
import { spotifyTokenRowCount } from './helpers/seed'

const STATE_COOKIE = 'spotify_oauth_state'

// Nothing here follows a redirect out to Spotify.
test('connect issues a random state matching its cookie, and the callback consumes it', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)

  const connect = await page.request.get('/dj/spotify/connect', { maxRedirects: 0 })
  const authorize = new URL(connect.headers()['location'])
  expect(authorize.origin).toBe('https://accounts.spotify.com')
  const state = authorize.searchParams.get('state')
  expect(state).not.toBe(seededEvent.djUserId)

  const cookie = (await page.context().cookies()).find((c) => c.name === STATE_COOKIE)
  expect(cookie).toMatchObject({ value: state, httpOnly: true, sameSite: 'Lax', path: '/dj/spotify' })

  // A matching state gets past the check; with no code it stops before any Spotify call.
  const callback = await page.request.get(`/dj/spotify/callback?state=${state}`, { maxRedirects: 0 })
  expect(callback.headers()['location']).toContain('reason=missing_params')
  expect((await page.context().cookies()).map((c) => c.name)).not.toContain(STATE_COOKIE)
})

test('a forged callback state is rejected and writes no token', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)

  const callback = await page.request.get(`/dj/spotify/callback?code=x&state=${seededEvent.djUserId}`, {
    maxRedirects: 0,
  })

  expect(callback.headers()['location']).toContain('/dj?spotify=error&reason=bad_state')
  expect(await spotifyTokenRowCount(seededEvent.djUserId)).toBe(0)
})

test('a wrong state is rejected even with a state cookie set', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.request.get('/dj/spotify/connect', { maxRedirects: 0 })
  expect((await page.context().cookies()).map((c) => c.name)).toContain(STATE_COOKIE)

  const callback = await page.request.get('/dj/spotify/callback?code=x&state=wrong', { maxRedirects: 0 })

  expect(callback.headers()['location']).toContain('/dj?spotify=error&reason=bad_state')
  expect(await spotifyTokenRowCount(seededEvent.djUserId)).toBe(0)
})

test('the callback requires a signed-in DJ', async ({ request }) => {
  const callback = await request.get('/dj/spotify/callback?code=x&state=y', { maxRedirects: 0 })
  expect(callback.headers()['location']).toContain('/dj/login')
})
