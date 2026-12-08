import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { loginAsDj } from './helpers/djLogin'
import { seedEvent, teardownEvent, seedEventSong, eventSongExists, seedSongRequest } from './helpers/seed'

async function addTyped(page: Page, list: string, title: string, artist: string) {
  const section = page.getByRole('region', { name: list, exact: true })
  // Doc 01 keyboard path: Enter in the title opens manual entry and focuses the artist; Enter there adds.
  await section.getByLabel('Song title').fill(title)
  await section.getByLabel('Song title').press('Enter')
  const artistInput = section.getByLabel('Artist', { exact: true })
  await expect(artistInput).toBeFocused()
  await artistInput.fill(artist)
  await artistInput.press('Enter')
  await expect(artistInput).toBeHidden()
}

// dnd-kit KeyboardSensor; gating mirrors e2e/trivia-editor.spec.ts.
async function keyboardMoveUp(page: Page, list: string, handleIndex: number) {
  const handles = page.getByRole('region', { name: list, exact: true }).getByRole('button', { name: 'Reorder song' })
  const handle = handles.nth(handleIndex)
  await handle.focus()
  await page.keyboard.press('Space')
  await expect(handle).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))
  await page.keyboard.press('ArrowUp')
  await expect(handles.nth(handleIndex - 1).locator('xpath=..')).toHaveAttribute(
    'style',
    /translate3d\(0px, [1-9][\d.]*px/
  )
  await page.keyboard.press('Space')
  await expect(handle).not.toHaveAttribute('aria-pressed', 'true')
}

test('planning tab: song lists', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/planning/songs`)
  await expect(page.getByRole('heading', { name: 'Songs' })).toBeVisible()

  const dnp = page.getByRole('region', { name: 'Do not play', exact: true })
  await addTyped(page, 'Do not play', 'Shout', 'Tears for Fears')
  await expect(dnp.getByText('Shout')).toBeVisible()
  await addTyped(page, 'Do not play', 'Shout', 'Tears for Fears')
  await expect(dnp.getByText('Already on this list')).toBeVisible()
  await expect(dnp.getByText('Shout')).toHaveCount(1)

  const must = page.getByRole('region', { name: 'Must play', exact: true })
  await addTyped(page, 'Must play', 'First Song', 'Artist A')
  await expect(must.getByText('First Song')).toBeVisible()
  await addTyped(page, 'Must play', 'Second Song', 'Artist B')
  await expect(must.getByText('Second Song')).toBeVisible()

  const reorder = page.waitForResponse(
    (res) => res.url().includes('/songs/reorder') && res.request().method() === 'PATCH'
  )
  await keyboardMoveUp(page, 'Must play', 1)
  expect((await reorder).ok()).toBe(true)

  await page.reload()
  await expect(must.locator('li')).toHaveText([/Second Song/, /First Song/])
  await expect(dnp.getByText('Shout')).toHaveCount(1)
})

test("planning songs: another DJ's song is untouchable, own song deletable, bad ids 404", async ({
  page,
  seededEvent,
}) => {
  const other = await seedEvent()
  try {
    const foreign = await seedEventSong(other.eventId, 'must_play', 'Foreign', 'X')
    const own = await seedEventSong(seededEvent.eventId, 'must_play', 'Mine', 'Y')
    await loginAsDj(page, seededEvent.djEmail)

    // Foreign song addressed via the caller's own event and via the foreign event.
    for (const eventId of [seededEvent.eventId, other.eventId]) {
      const url = `/api/dj/${eventId}/songs/${foreign.id}`
      expect((await page.request.patch(url, { data: { note: 'hax' } })).status()).toBe(404)
      expect((await page.request.delete(url)).status()).toBe(404)
    }
    expect(await eventSongExists(foreign.id)).toBe(true)

    expect((await page.request.delete(`/api/dj/${seededEvent.eventId}/songs/not-a-uuid`)).status()).toBe(404)
    expect((await page.request.patch(`/api/dj/not-a-uuid/songs/${own.id}`, { data: { note: null } })).status()).toBe(404)

    await page.goto(`/dj/${seededEvent.eventId}/planning/songs`)
    const must = page.getByRole('region', { name: 'Must play', exact: true })
    await must.getByRole('button', { name: 'Remove Mine' }).click()
    await expect(must.getByText('Mine')).toHaveCount(0)
    await page.reload()
    await expect(must.getByText('Mine')).toHaveCount(0)
    expect(await eventSongExists(own.id)).toBe(false)
  } finally {
    await teardownEvent(other)
  }
})

test('queue flags a pending request that matches do-not-play, refreshed on focus', async ({ page, seededEvent }) => {
  await seedSongRequest(seededEvent.eventId, { id: 'dnp-track', title: 'Shout', artist: 'Tears for Fears' })
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/song-requests`)
  await expect(page.getByText('Shout — Tears for Fears')).toBeVisible()
  await expect(page.getByText('Do not play')).toHaveCount(0)

  // Added after the queue loaded, as if from the planning tab.
  await seedEventSong(seededEvent.eventId, 'do_not_play', 'Shout', 'Tears for Fears')
  // The queue text is server-rendered, so the focus listener may not be attached yet: re-dispatch until it is.
  await expect(async () => {
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(page.getByText('Do not play')).toBeVisible({ timeout: 1000 })
  }).toPass()
})
