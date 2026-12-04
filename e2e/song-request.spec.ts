// Covers the guest request/upvote loop and the two DB-level dedupe guarantees in
// lib/db/songRequests.ts / lib/db/requestVotes.ts.
//
// Spotify search note: app/api/music/search/route.ts (searchTracks) calls the
// real Spotify Web API with no mock/test mode, which isn't viable to exercise
// deterministically in CI. Instead of driving the search UI, every test here
// POSTs straight to /api/requests — the same endpoint RequestsPlayClient's
// "Request"/"Upvote" buttons call — and verifies the result either through the
// guest page's Supabase Realtime refetch (test 1) or through a fresh page load
// (tests 2 and 3). This still exercises the full submitOrVoteRequest/addVote
// DB path; it only skips the Spotify lookup itself.
import { createClient } from '@supabase/supabase-js'
import { test, expect } from './helpers/fixtures'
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
function requestCard(locatorRoot: import('@playwright/test').Page, title: string) {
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

test('guest requests a track, another table upvotes it, DJ rejects it off the pending list', async ({
  page,
  browser,
  seededEvent,
}) => {
  const track = uniqueTrack('core-loop')

  // Guest A picks a table, then "requests" the track via the API (see Spotify
  // note above) while watching the page that should pick it up over Realtime.
  await page.goto(`/requests/${seededEvent.joinCode}`)
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: seededEvent.tables[0].label }).click()
  await expect(page.getByRole('heading', { name: 'Request a song' })).toBeVisible()

  await page.request.post('/api/requests', {
    data: { eventId: seededEvent.eventId, tableId: seededEvent.tables[0].id, track },
  })

  await expect(requestCard(page, track.title).getByText('1 votes', { exact: true })).toBeVisible()

  // Guest B, at a different table, upvotes the same track.
  const guestBContext = await browser.newContext()
  const guestBPage = await guestBContext.newPage()
  await guestBPage.goto(`/requests/${seededEvent.joinCode}`)
  await guestBPage.getByRole('button', { name: seededEvent.tables[1].label }).click()

  await expect(requestCard(guestBPage, track.title).getByText('1 votes', { exact: true })).toBeVisible()
  await guestBPage.getByRole('button', { name: 'Upvote' }).click()
  await expect(guestBPage.getByRole('button', { name: 'Upvoted' })).toBeVisible()

  // Guest A's page should see the vote count bump via Realtime too.
  await expect(requestCard(page, track.title).getByText('2 votes', { exact: true })).toBeVisible()

  // DJ logs in (magic link, reusing the dj-login.spec.ts pattern) as the auth
  // user that actually owns this seeded event, then rejects the request.
  const djEmail = await djEmailFor(seededEvent.djUserId)
  const djContext = await browser.newContext()
  const djPage = await djContext.newPage()

  await djPage.goto('/dj/login')
  await djPage.getByPlaceholder('you@example.com').fill(djEmail)
  await djPage.getByRole('button', { name: 'Send magic link' }).click()
  await djPage.waitForLoadState('networkidle')

  const magicLink = await waitForMagicLink({
    baseUrl: process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324',
    email: djEmail,
  })
  await djPage.goto(magicLink)
  await expect(djPage).toHaveURL(/\/dj$/)

  await djPage.goto(`/dj/${seededEvent.eventId}/requests`)
  await expect(requestCard(djPage, track.title).getByText('2 votes', { exact: true })).toBeVisible()
  await djPage.getByRole('button', { name: 'Reject' }).click()

  // Rejected requests move out of status='pending', so guest A's Realtime
  // refetch should drop it from the pending list.
  await expect(requestCard(page, track.title)).toHaveCount(0)

  await guestBContext.close()
  await djContext.close()
})

test('two concurrent requests for the same track from different tables collapse into one row with two votes', async ({
  page,
  seededEvent,
}) => {
  const track = uniqueTrack('race')

  // Fired concurrently (not sequential UI clicks) so both land inside the
  // lookup-then-insert window submitOrVoteRequest guards against via the
  // song_requests_pending_track_idx unique index + 23505 fallback-to-vote path.
  await Promise.all([
    page.request.post('/api/requests', {
      data: { eventId: seededEvent.eventId, tableId: seededEvent.tables[0].id, track },
    }),
    page.request.post('/api/requests', {
      data: { eventId: seededEvent.eventId, tableId: seededEvent.tables[1].id, track },
    }),
  ])

  await page.goto(`/requests/${seededEvent.joinCode}`)
  await page.getByRole('button', { name: seededEvent.tables[0].label }).click()

  // Exactly one row for the track, with both tables' votes counted on it.
  await expect(requestCard(page, track.title)).toHaveCount(1)
  await expect(requestCard(page, track.title).getByText('2 votes', { exact: true })).toBeVisible()
})

test('voting twice from the same table only counts once', async ({ page, seededEvent }) => {
  const track = uniqueTrack('dedupe')

  // Table 0 creates the pending request; table 1 "votes" twice concurrently.
  await page.request.post('/api/requests', {
    data: { eventId: seededEvent.eventId, tableId: seededEvent.tables[0].id, track },
  })
  await Promise.all([
    page.request.post('/api/requests', {
      data: { eventId: seededEvent.eventId, tableId: seededEvent.tables[1].id, track },
    }),
    page.request.post('/api/requests', {
      data: { eventId: seededEvent.eventId, tableId: seededEvent.tables[1].id, track },
    }),
  ])

  await page.goto(`/requests/${seededEvent.joinCode}`)
  await page.getByRole('button', { name: seededEvent.tables[0].label }).click()

  // Table 0's implicit vote (from creating the request) + table 1's single
  // deduped vote = 2, not 3 — request_votes' (request_id, table_id) upsert
  // with ignoreDuplicates swallows table 1's second POST as a no-op.
  await expect(requestCard(page, track.title).getByText('2 votes', { exact: true })).toBeVisible()
})
