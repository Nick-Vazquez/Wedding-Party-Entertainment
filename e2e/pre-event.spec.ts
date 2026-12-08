// A6: the pre-event landing page, pre-requests and the phase switch.
import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { seedGuest, updateSeededEvent } from './helpers/seed'
import { loginAsDj } from './helpers/djLogin'

const HOUR = 60 * 60 * 1000
const inMs = (ms: number) => new Date(Date.now() + ms).toISOString()

async function saveGuestPages(dj: Page, eventId: string, change: () => Promise<unknown>) {
  await dj.goto(`/dj/${eventId}/details`)
  await change()
  await dj.getByRole('button', { name: 'Save guest pages' }).click()
  await expect(
    dj.locator('form').filter({ has: dj.getByRole('button', { name: 'Save guest pages' }) }).getByText('Saved.', { exact: true })
  ).toBeVisible()
}

// Requester names live on Song Requests (D6), as one choice.
async function saveRequesterNames(dj: Page, eventId: string, choice: 'Never' | 'During event' | 'Always') {
  await dj.goto(`/dj/${eventId}/song-requests`)
  await dj.getByRole('radio', { name: choice }).check()
  await dj.getByRole('button', { name: 'Save names setting' }).click()
  await expect(
    dj.locator('form').filter({ has: dj.getByRole('button', { name: 'Save names setting' }) }).getByText('Saved.', { exact: true })
  ).toBeVisible()
  await expect(dj.getByRole('radio', { name: choice })).toBeChecked()
}

test('pre-event page, seating toggle, tagged pre-request and override to live', async ({
  page,
  browser,
  seededEvent,
}) => {
  const { joinCode, eventId, djEmail } = seededEvent
  await updateSeededEvent(eventId, {
    starts_at: inMs(72 * HOUR),
    timezone: 'UTC',
    subtitle: 'Sam and Alex',
    enabled_apps: ['trivia', 'song_requests'],
  })

  await page.goto(`/event/${joinCode}`)
  await expect(page.getByRole('heading', { name: `e2e event ${joinCode}` })).toBeVisible()
  await expect(page.getByText('Sam and Alex')).toBeVisible()
  await expect(page.getByRole('timer')).toContainText('2d 23h')
  await expect(page.getByRole('link', { name: 'What gets you on the dance floor?' })).toBeVisible()
  for (const name of ['Find your table', 'Play trivia', 'Live display']) {
    await expect(page.getByRole('link', { name })).toHaveCount(0)
  }

  const direct = await browser.newPage()
  await direct.goto(`/play/${joinCode}`)
  await expect(direct.getByText("Trivia isn't open yet.")).toBeVisible()
  await direct.goto(`/find/${joinCode}`)
  await expect(direct.getByText("Seating isn't published yet.")).toBeVisible()

  const guest = await seedGuest(eventId, 'Early Ellen')
  const title = `early song ${randomUUID()}`
  const response = await direct.request.post('/api/requests', {
    data: {
      eventId,
      voterId: randomUUID(),
      requester: { guestId: guest.id },
      track: { provider: 'spotify', providerTrackId: title, title, artist: 'A', albumArtUrl: null, isrc: null },
    },
  })
  expect(response.ok()).toBe(true)
  const list = await browser.newPage()
  await list.goto(`/requests/${joinCode}`)
  await expect(list.getByText(title)).toBeVisible()
  await expect(list.getByText('requested by')).toHaveCount(0)
  await expect(list.getByText('pre-event', { exact: true })).toHaveCount(0)

  const dj = await browser.newPage()
  await loginAsDj(dj, djEmail)
  await dj.goto(`/dj/${eventId}/song-requests`)
  const row = dj.locator('[data-slot="card"]').filter({ hasText: title })
  await expect(row.getByText('pre-event', { exact: true })).toBeVisible()
  await expect(row.getByText('requested by Early Ellen')).toBeVisible()

  // Every change below reaches the already open pages without a reload.
  // Seating publish lives on the Guests tab (02 decision 4) and saves on flip.
  await dj.goto(`/dj/${eventId}/guests`)
  // The input is visually hidden behind the drawn switch; tap the label like a person would.
  await dj.getByText('Seating published', { exact: true }).click()
  await expect(dj.getByRole('switch', { name: 'Seating published' })).toBeChecked()
  await expect(
    dj.locator('form').filter({ has: dj.getByRole('switch', { name: 'Seating published' }) }).getByText('Saved.', { exact: true })
  ).toBeVisible()
  await saveRequesterNames(dj, eventId, 'Always')
  await expect(page.getByRole('link', { name: 'Find your table' })).toBeVisible()
  await expect(direct.getByRole('heading', { name: 'Find your table' })).toBeVisible()
  await expect(list.getByText('requested by Early Ellen')).toBeVisible()

  await saveGuestPages(dj, eventId, () => dj.getByLabel('Phase').selectOption('live'))
  await expect(page.getByRole('link', { name: 'Play trivia', includeHidden: true })).toBeAttached()
  await expect(page.getByRole('timer')).toHaveCount(0)
  await expect(dj.getByLabel('Phase')).toHaveValue('live')
  // "Always" covers the live phase too; "Before the event" alone isn't a choice any more (D-31).
  await expect(list.getByText('requested by Early Ellen')).toBeVisible()
  await saveRequesterNames(dj, eventId, 'Never')
  await expect(list.getByText('requested by')).toHaveCount(0)
  // Saving Guest pages on Details leaves seating published alone.
  await direct.goto(`/find/${joinCode}`)
  await expect(direct.getByRole('heading', { name: 'Find your table' })).toBeVisible()
  await expect(direct.getByText("Seating isn't published yet.")).toHaveCount(0)

  for (const other of [direct, list, dj]) await other.close()
})

test('an open page goes live by itself two hours before the start', async ({ page, seededEvent }) => {
  const { joinCode, eventId } = seededEvent
  await updateSeededEvent(eventId, { starts_at: inMs(2 * HOUR + 8000), timezone: 'UTC' })

  await page.goto(`/event/${joinCode}`)
  await expect(page.getByRole('timer')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Live display', includeHidden: true })).toBeAttached({ timeout: 20_000 })
})
