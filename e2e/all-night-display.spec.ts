import { createClient } from '@supabase/supabase-js'
import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { seedDjProfile, seedQuestion, seedSongRequest } from './helpers/seed'
import { loginAsDj } from './helpers/djLogin'

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })

async function openDisplay(page: Page, joinCode: string) {
  await page.goto(`/display/${joinCode}`)
  await expect(page.getByRole('img', { name: 'QR code to join' })).toBeVisible()
}

test('the display runs without a session and follows the live panel', async ({ browser, page, seededEvent }) => {
  const { eventId, joinCode } = seededEvent
  const { id: requestId } = await seedSongRequest(eventId, { id: 'req-track', title: 'Requested Song', artist: 'Band' })

  const display = await (await browser.newContext()).newPage()
  await openDisplay(display, joinCode)
  await expect(heading(display, `e2e event ${joinCode}`)).toBeVisible()
  await expect(display.getByText('Scan to find your table')).toBeVisible()

  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${eventId}/live`)
  await expect(page.getByRole('button', { name: 'Spotify' })).toBeDisabled()

  await page.getByRole('button', { name: 'Standings' }).click()
  await expect(heading(display, 'Leaderboard')).toBeVisible()

  // An announcement appears within 2 seconds, and can be taken down.
  await page.getByRole('textbox', { name: 'Announcement' }).fill('Cake is served')
  await page.getByRole('button', { name: 'Announce', exact: true }).click()
  await expect(heading(display, 'Cake is served')).toBeVisible({ timeout: 2000 })
  await page.getByRole('button', { name: 'Clear announcement' }).click()
  await expect(heading(display, 'Leaderboard')).toBeVisible()

  // Choosing a queued request shows it and marks it played.
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByText('No queued requests.')).toBeVisible()
  await page.getByRole('button', { name: 'Now playing' }).click()
  await expect(heading(display, 'Requested Song')).toBeVisible()
  const { data } = await admin().from('song_requests').select('status').eq('id', requestId).single()
  expect(data?.status).toBe('played')

  const track = {
    provider: 'spotify',
    providerTrackId: 'searched',
    title: 'Searched Song',
    artist: 'Singer',
    albumArtUrl: null,
    isrc: null,
  }
  await page.route('**/api/music/search*', (route) => route.fulfill({ json: { tracks: [track] } }))
  await page.getByLabel('Search for a track').fill('searched')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.getByRole('button', { name: 'Searched Song — Singer' }).click()
  await expect(heading(display, 'Searched Song')).toBeVisible()

  // Failed requests keep the last content, and it catches up afterwards.
  await display.route('**/api/display/*', (route) => route.abort())
  await page.getByRole('button', { name: 'Welcome' }).click()
  await expect(page.getByRole('button', { name: 'Welcome' })).toHaveAttribute('aria-pressed', 'true')
  await display.waitForTimeout(1500)
  await expect(heading(display, 'Searched Song')).toBeVisible()
  await display.unroute('**/api/display/*')
  await display.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(display.getByText('Scan to find your table')).toBeVisible()
})

test('trivia takes over, shows standings, and hands the screen back', async ({ browser, page, seededEvent }) => {
  const { eventId, joinCode } = seededEvent
  await seedQuestion(eventId, 0, 'What is 2+2?', ['3', '4'], 1)

  const display = await (await browser.newContext()).newPage()
  await openDisplay(display, joinCode)

  // The session is created after the display loaded; a pending one changes nothing.
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${eventId}/session`)
  await expect(page.getByRole('heading', { name: 'Trivia', level: 1 })).toBeVisible()
  await expect(display.getByText('Scan to find your table')).toBeVisible()

  await page.getByRole('button', { name: 'Start trivia' }).click()
  await expect(heading(display, 'What is 2+2?')).toBeVisible()
  await expect(display.getByText('0 / 2 tables answered')).toBeVisible()

  await page.getByRole('button', { name: 'Reveal answer' }).click()
  await expect(display.getByText('Correct answer: option 2')).toBeVisible()
  await expect(heading(display, 'Leaderboard')).toBeVisible({ timeout: 20_000 })

  await page.getByRole('button', { name: 'Finish trivia' }).click()
  await expect(page.getByRole('button', { name: 'Trivia finished' })).toBeDisabled()
  await expect(heading(display, 'Leaderboard')).toBeVisible()

  // Age the finish time (set by the database) past the 2 minutes.
  const { data } = await admin().from('sessions').select('id, finished_at').eq('event_id', eventId).single()
  expect(data?.finished_at).not.toBeNull()
  await admin()
    .from('sessions')
    .update({ finished_at: new Date(Date.now() - 121_000).toISOString() })
    .eq('id', data!.id)
  await expect(display.getByText('Scan to find your table')).toBeVisible({ timeout: 20_000 })
})

test('rotation, the Spotify source and a late DJ profile reach an untouched display', async ({
  page,
  seededEvent,
}) => {
  const { eventId, joinCode, djUserId } = seededEvent
  // spotify_queue_public stays off: choosing the source is what lets the display read it.
  await admin().from('spotify_queue_snapshot').insert({
    event_id: eventId,
    now_playing: { id: 'a', title: 'Live Song', artist: 'DJ' },
    queue: [{ id: 'b', title: 'Next Song', artist: 'DJ' }],
  })
  await admin()
    .from('display_state')
    .insert({ event_id: eventId, now_playing_source: 'spotify' })
  await admin()
    .from('events')
    .update({ branding: { welcomeSeconds: 5, nowPlayingSeconds: 5 } })
    .eq('id', eventId)

  await page.goto(`/display/${joinCode}`)
  await expect(heading(page, 'Live Song')).toBeVisible({ timeout: 12_000 })
  await expect(page.getByText('Next Song — DJ')).toBeVisible()
  await expect(page.getByText('Scan to find your table')).toBeVisible({ timeout: 12_000 })

  await expect(page.locator('footer')).toHaveCount(0)
  await seedDjProfile(djUserId, { business_name: 'Night Shift' })
  await expect(page.locator('footer')).toHaveText('Music by Night Shift', { timeout: 20_000 })
})

test('the setup pane saves the display defaults', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/live`)
  await page.getByLabel('Rotate Now playing').uncheck()
  await page.getByLabel('Welcome seconds').fill('30')
  await page.getByLabel('Announcement seconds').fill('45')
  await page.getByRole('button', { name: 'Save display settings' }).click()
  await expect(
    page.locator('form').filter({ has: page.getByRole('button', { name: 'Save display settings' }) }).getByText('Saved.', { exact: true })
  ).toBeVisible()
  await expect(page.getByLabel('Rotate Now playing')).not.toBeChecked()
  await expect(page.getByLabel('Welcome seconds')).toHaveValue('30')
  await expect(page.getByLabel('Announcement seconds')).toHaveValue('45')
})
