// Covers the guest request/upvote loop, requester names, and the dedupe/claim
// guarantees in lib/db/songRequests.ts / lib/db/requestVotes.ts.
//
// Spotify search note: app/api/music/search/route.ts calls the real Spotify Web
// API with no mock mode. UI-driven tests stub that route in the browser; the
// rest POST straight to the request/vote endpoints.
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import type { Browser, Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { seedGuest, seedSongRequest, type SeededEvent } from './helpers/seed'
import { waitForMagicLink } from './helpers/mailpit'

function uniqueTrack(label: string) {
  return {
    provider: 'spotify' as const,
    providerTrackId: `t-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    title: `${label} song`,
    artist: 'Test Artist',
    albumArtUrl: null as string | null,
    isrc: null as string | null,
  }
}

// RequestRow (components/RequestRow.tsx) renders the title/artist and the vote
// count as two separate <p> siblings inside a [data-slot="card"] container —
// not one text node — so a single getByText(/title.*votes/) regex can never
// match. Scope to the card, then assert the vote-count paragraph within it
// (format is "N votes", no parentheses).
function requestCard(locatorRoot: Page, title: string) {
  return locatorRoot.locator('[data-slot="card"]').filter({ hasText: title })
}

// Looks up the seeded DJ's email so we can log in as the same auth user that
// owns the seeded event (seedEvent only returns the djUserId, not the email it
// generated). Built inline here rather than added to e2e/helpers/seed.ts since
// it's only needed by this one test.
async function djEmailFor(djUserId: string): Promise<string> {
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
  const { data, error } = await admin.auth.admin.getUserById(djUserId)
  if (error) throw error
  if (!data.user?.email) throw new Error(`seeded DJ ${djUserId} has no email`)
  return data.user.email
}

async function openGuest(browser: Browser, event: SeededEvent) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(`/requests/${event.joinCode}`)
  await page.waitForLoadState('networkidle')
  return { context, page }
}

async function requestViaUi(page: Page, track: ReturnType<typeof uniqueTrack>) {
  await page.route('**/api/music/search*', (route) => route.fulfill({ json: { tracks: [track] } }))
  await page.getByPlaceholder('Search for a song...').fill(track.title)
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.getByRole('button', { name: 'Request', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Requested!' })).toBeVisible()
}

async function loginAsDj(page: Page, event: SeededEvent) {
  const email = await djEmailFor(event.djUserId)
  await page.goto('/dj/login')
  await page.getByPlaceholder('you@example.com').fill(email)
  await page.getByRole('button', { name: 'Send magic link' }).click()
  await page.waitForLoadState('networkidle')
  const magicLink = await waitForMagicLink({
    baseUrl: process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324',
    email,
  })
  await page.goto(magicLink)
  await expect(page).toHaveURL(/\/dj$/)
}

function postRequest(page: Page, event: SeededEvent, track: object, requester?: object, voterId = randomUUID()) {
  return page.request.post('/api/requests', { data: { eventId: event.eventId, voterId, requester, track } })
}

test('linked, freeform and anonymous requests, a second voter, and the names toggle', async ({
  browser,
  seededEvent,
}) => {
  await seedGuest(seededEvent.eventId, 'Sarah Connor', seededEvent.tables[0].id)
  const linkedTrack = uniqueTrack('linked')
  const freeTrack = uniqueTrack('freeform')
  const anonTrack = uniqueTrack('anonymous')

  const linked = await openGuest(browser, seededEvent)
  await expect(linked.page.getByRole('button', { name: 'Change table' })).toHaveCount(0)
  await linked.page.getByRole('button', { name: 'Add your name' }).click()
  await linked.page.getByLabel('Your name').fill('Sarah')
  await linked.page.getByRole('button', { name: 'Sarah Connor' }).click()
  await expect(linked.page.getByText('Requesting as Sarah Connor')).toBeVisible()
  await requestViaUi(linked.page, linkedTrack)

  const free = await openGuest(browser, seededEvent)
  await free.page.getByRole('button', { name: 'Add your name' }).click()
  await free.page.getByLabel('Your name').fill('  Dave  ')
  await free.page.getByRole('button', { name: 'Save' }).click()
  await expect(free.page.getByText('Requesting as Dave')).toBeVisible()
  // Saved on the device, so it survives a reload.
  await free.page.reload()
  await expect(free.page.getByText('Requesting as Dave')).toBeVisible()
  await requestViaUi(free.page, freeTrack)

  const anon = await openGuest(browser, seededEvent)
  await requestViaUi(anon.page, anonTrack)

  // A second device votes; its vote persists across a reload.
  const linkedCard = requestCard(anon.page, linkedTrack.title).filter({ hasText: 'votes' })
  await expect(linkedCard.getByText('1 votes', { exact: true })).toBeVisible()
  await linkedCard.getByRole('button', { name: 'Upvote' }).click()
  await expect(linkedCard.getByText('2 votes', { exact: true })).toBeVisible()
  await anon.page.reload()
  await expect(requestCard(anon.page, linkedTrack.title).getByRole('button', { name: 'Upvoted' })).toBeVisible()

  // Toggle off by default.
  await expect(anon.page.getByText('requested by')).toHaveCount(0)
  const display = await openGuest(browser, seededEvent)
  await display.page.goto(`/requests/${seededEvent.joinCode}/display`)
  await display.page.waitForLoadState('networkidle')
  await expect(requestCard(display.page, linkedTrack.title)).toBeVisible()
  await expect(display.page.getByText('requested by')).toHaveCount(0)

  const dj = await openGuest(browser, seededEvent)
  await loginAsDj(dj.page, seededEvent)
  await dj.page.goto(`/dj/${seededEvent.eventId}/song-requests`)
  await expect(requestCard(dj.page, linkedTrack.title).getByText('requested by Sarah Connor')).toBeVisible()
  await expect(requestCard(dj.page, freeTrack.title).getByText('requested by Dave')).toBeVisible()
  await expect(requestCard(dj.page, anonTrack.title)).toBeVisible()
  await expect(requestCard(dj.page, anonTrack.title).getByText('requested by')).toHaveCount(0)

  // Turning the toggle on reaches open guest and display pages without a reload.
  // Requester names moved to the Song Requests tab (D6).
  await dj.page.goto(`/dj/${seededEvent.eventId}/song-requests`)
  await expect(dj.page.getByRole('radio', { name: 'Never' })).toBeChecked()
  await dj.page.getByRole('radio', { name: 'During event' }).check()
  await dj.page.getByRole('button', { name: 'Save names setting' }).click()
  await expect(
    dj.page.locator('form').filter({ has: dj.page.getByRole('button', { name: 'Save names setting' }) }).getByText('Saved.', { exact: true })
  ).toBeVisible()
  await expect(dj.page.getByRole('radio', { name: 'During event' })).toBeChecked()
  for (const { page } of [anon, display]) {
    await expect(requestCard(page, freeTrack.title).getByText('requested by Dave')).toBeVisible()
  }

  // Rejecting happens in place on the tab, and the request leaves guest lists over Realtime.
  await dj.page.getByRole('navigation', { name: 'Event sections' }).getByRole('link', { name: 'Song Requests' }).click()
  const songRequestsUrl = `/dj/${seededEvent.eventId}/song-requests`
  await expect(dj.page).toHaveURL(new RegExp(`${songRequestsUrl}$`))
  await requestCard(dj.page, anonTrack.title).getByRole('button', { name: 'Reject' }).click()
  await expect(requestCard(dj.page, anonTrack.title)).toHaveCount(0)
  await expect(dj.page).toHaveURL(new RegExp(`${songRequestsUrl}$`))
  await expect(requestCard(dj.page, linkedTrack.title)).toBeVisible()
  await expect(requestCard(anon.page, anonTrack.title).filter({ hasText: 'votes' })).toHaveCount(0)
  // Stays rejected after a reload, i.e. the server action persisted it.
  await dj.page.reload()
  await expect(requestCard(dj.page, linkedTrack.title)).toBeVisible()
  await expect(requestCard(dj.page, anonTrack.title)).toHaveCount(0)

  for (const { context } of [linked, free, anon, display, dj]) await context.close()
})

test('only a named re-request claims an anonymous request, and the first requester is kept', async ({
  page,
  seededEvent,
}) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!)
  const track = uniqueTrack('claim')
  const stored = async () => {
    const { data, error } = await admin
      .from('song_requests')
      .select('id, requester_name, requester_guest_id, requester_voter_id')
      .eq('spotify_track_id', track.providerTrackId)
      .single()
    if (error) throw error
    return data
  }

  // A guest ID that isn't on this event's list leaves the request anonymous.
  await postRequest(page, seededEvent, track, { guestId: randomUUID() })
  const created = await stored()
  expect(created.requester_name).toBeNull()
  expect(created.requester_voter_id).not.toBeNull()

  const upvote = await page.request.post(`/api/requests/${created.id}/vote`, { data: { voterId: randomUUID() } })
  expect(upvote.ok()).toBe(true)
  expect((await stored()).requester_name).toBeNull()

  const guest = await seedGuest(seededEvent.eventId, 'Kyle Reese')
  await postRequest(page, seededEvent, track, { guestId: guest.id })
  // The claim names it; the device that asked first stays.
  expect(await stored()).toMatchObject({
    requester_name: 'Kyle Reese',
    requester_guest_id: guest.id,
    requester_voter_id: created.requester_voter_id,
  })

  await postRequest(page, seededEvent, track, { name: 'Someone Else' })
  expect((await stored()).requester_name).toBe('Kyle Reese')
})

test('concurrent requests for one track collapse into one row with two votes', async ({ page, seededEvent }) => {
  const track = uniqueTrack('race')

  // Both land inside the lookup-then-insert window submitOrVoteRequest guards via
  // the song_requests_pending_track_idx unique index + 23505 fallback.
  await Promise.all([postRequest(page, seededEvent, track), postRequest(page, seededEvent, track)])

  await page.goto(`/requests/${seededEvent.joinCode}`)
  await expect(requestCard(page, track.title)).toHaveCount(1)
  await expect(requestCard(page, track.title).getByText('2 votes', { exact: true })).toBeVisible()
})

test('voting twice from the same device only counts once', async ({ page, seededEvent }) => {
  const track = uniqueTrack('dedupe')
  const voterId = randomUUID()

  await postRequest(page, seededEvent, track)
  await Promise.all([
    postRequest(page, seededEvent, track, undefined, voterId),
    postRequest(page, seededEvent, track, undefined, voterId),
  ])

  await page.goto(`/requests/${seededEvent.joinCode}`)
  await expect(requestCard(page, track.title).getByText('2 votes', { exact: true })).toBeVisible()
})

test('a failed accept puts the request back in place with its reason', async ({ page, seededEvent }) => {
  // The seeded DJ has never connected Spotify, so accepting can't queue the track.
  await seedSongRequest(seededEvent.eventId, { id: `t-accept-${randomUUID()}`, title: 'Accept me', artist: 'A' })
  await loginAsDj(page, seededEvent)
  await page.goto(`/dj/${seededEvent.eventId}/song-requests`)

  await requestCard(page, 'Accept me').getByRole('button', { name: 'Accept' }).click()
  await expect(requestCard(page, 'Accept me').getByRole('link', { name: 'Reconnect Spotify' })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/dj/${seededEvent.eventId}/song-requests$`))
})

// Approved pre-event requests are exported to the DJ's playlist, so the public
// REST endpoint must not let a caller approve their own.
test('the anon key can only insert pending requests', async ({ request, seededEvent }) => {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const insert = (status: string) =>
    request.post(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/song_requests`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      data: {
        event_id: seededEvent.eventId,
        spotify_track_id: uniqueTrack(status).providerTrackId,
        title: `${status} song`,
        artist: 'Test Artist',
        status,
        pre_event: true,
      },
    })

  for (const status of ['accepted', 'played', 'rejected']) {
    const response = await insert(status)
    expect(response.status(), status).toBe(401)
    expect((await response.json()).code, status).toBe('42501')
  }
  expect((await insert('pending')).status()).toBe(201)
})
