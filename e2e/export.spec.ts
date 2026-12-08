import { test, expect } from './helpers/fixtures'
import { readFile } from 'node:fs/promises'
import { loginAsDj } from './helpers/djLogin'
import {
  seedEvent,
  teardownEvent,
  seedEventSong,
  seedPreEventRequest,
  seedRunOfShowItem,
  seedSpotifyConnection,
  updateSeededEvent,
} from './helpers/seed'

const csvPath = (eventId: string) => `/api/dj/${eventId}/export/songs.csv`

test('song CSV: the owning DJ downloads every section in order', async ({ page, seededEvent }) => {
  const { eventId } = seededEvent
  await updateSeededEvent(eventId, { name: 'Zoë "&" Dev' })
  const atLast = {
    title: 'At Last',
    artist: 'Etta James',
    isrc: null,
    provider: null,
    providerTrackId: null,
    albumArtUrl: null,
  }
  await seedRunOfShowItem(eventId, 'First dance', {
    fields: { planned_minutes: 1170, song: atLast, song_note: 'full length' },
  })
  await seedEventSong(eventId, 'do_not_play', 'Blocked Song', 'Nobody')
  await seedEventSong(eventId, 'must_play', 'Hello, "World"', 'Comma Band')
  await seedPreEventRequest(eventId, 'Fewer Votes')
  await seedPreEventRequest(eventId, 'More Votes', { status: 'played', votes: 2 })
  await seedPreEventRequest(eventId, 'x'.repeat(250))
  await seedPreEventRequest(eventId, 'Still Pending', { status: 'pending' })
  await seedPreEventRequest(eventId, 'Night Of', { preEvent: false })

  await loginAsDj(page, seededEvent.djEmail)
  const res = await page.request.get(csvPath(eventId))

  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('text/csv; charset=utf-8')
  expect(res.headers()['cache-control']).toBe('no-store')
  expect(res.headers()['content-disposition']).toBe(
    `attachment; filename="Zoe-Dev-songs.csv"; filename*=UTF-8''Zo%C3%AB%20%22%26%22%20Dev-songs.csv`
  )

  const body = await res.body()
  expect([...body.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  expect(body.subarray(3).toString('utf8').split('\r\n')).toEqual([
    'section,order,moment,planned_time,title,artist,isrc,note,source',
    'run_of_show,1,First dance,7:30 PM,At Last,Etta James,,full length,dj',
    'must_play,1,,,"Hello, ""World""",Comma Band,,,dj',
    'requests,1,,,More Votes,Guest Artist,,,guest',
    'requests,2,,,Fewer Votes,Guest Artist,,,guest',
    `requests,3,,,${'x'.repeat(200)},Guest Artist,,,guest`,
    'do_not_play,1,,,Blocked Song,Nobody,,,dj',
    '',
  ])
})

test('song CSV: 401 signed out, 404 for another DJ', async ({ page, seededEvent }) => {
  expect((await page.request.get(csvPath(seededEvent.eventId))).status()).toBe(401)

  const other = await seedEvent()
  try {
    await loginAsDj(page, other.djEmail)
    expect((await page.request.get(csvPath(seededEvent.eventId))).status()).toBe(404)
  } finally {
    await teardownEvent(other)
  }
})

const freeText = (title: string, artist: string) => ({
  title,
  artist,
  isrc: null,
  provider: null,
  providerTrackId: null,
  albumArtUrl: null,
})

async function seedOneOfEach(eventId: string) {
  await seedRunOfShowItem(eventId, 'First dance', { fields: { song: freeText('At Last', 'Etta James') } })
  await seedEventSong(eventId, 'must_play', 'September', 'Earth, Wind & Fire')
  await seedEventSong(eventId, 'do_not_play', 'Blocked Song', 'Nobody')
  await seedPreEventRequest(eventId, 'Guest Pick')
}

test('export tab: counts, CSV download, printable list, and connect when not connected', async ({ page, seededEvent }) => {
  const { eventId } = seededEvent
  await seedOneOfEach(eventId)
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${eventId}/export`)

  const counts = page.getByRole('list', { name: 'Songs by section' }).getByRole('listitem')
  await expect(counts).toHaveText(['Run of show1', 'Must-play1', 'Requests1', 'Do not play1'])
  await expect(page.getByRole('link', { name: 'Connect Spotify' })).toHaveAttribute('href', '/dj/spotify/connect')
  await expect(page.getByText("Each connected DJ uses one of the app's 5 Spotify development seats.")).toBeVisible()

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Download CSV' }).click(),
  ])
  const lines = (await readFile(await download.path(), 'utf8')).replace(/^\uFEFF/, '').trim().split('\r\n')
  expect(lines[0]).toBe('section,order,moment,planned_time,title,artist,isrc,note,source')
  expect(lines.slice(1).map((l) => l.split(',')[0])).toEqual(['run_of_show', 'must_play', 'requests', 'do_not_play'])

  const [print] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Printable list' }).click(),
  ])
  for (const [section, title] of [
    ['Run of show', 'At Last'],
    ['Must-play', 'September'],
    ['Requests', 'Guest Pick'],
    ['Do not play', 'Blocked Song'],
  ]) {
    await expect(print.getByRole('region', { name: section }).getByRole('checkbox', { name: new RegExp(title) })).toBeVisible()
  }
  await expect(print.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  // Phone width: nothing scrolls sideways.
  await print.setViewportSize({ width: 375, height: 700 })
  expect(await print.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})

test('export tab: an empty event has nothing to print or export', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/export`)
  await expect(page.getByRole('button', { name: 'Nothing to export' })).toBeDisabled()

  await page.goto(`/dj/${seededEvent.eventId}/export/print`)
  await expect(page.getByRole('heading', { name: 'No songs yet' })).toBeVisible()
})

test('print list: another DJ is sent away', async ({ page, seededEvent }) => {
  const other = await seedEvent()
  try {
    await loginAsDj(page, other.djEmail)
    await page.goto(`/dj/${seededEvent.eventId}/export/print`)
    await expect(page).toHaveURL(/\/dj$/)
  } finally {
    await teardownEvent(other)
  }
})

test('export tab: a connection without the playlist scope asks to reconnect', async ({ page, seededEvent }) => {
  await seedOneOfEach(seededEvent.eventId)
  await seedSpotifyConnection(seededEvent.djUserId, 'user-read-playback-state')
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/export`)

  await expect(page.getByRole('link', { name: 'Reconnect Spotify to export playlists.' })).toHaveAttribute(
    'href',
    '/dj/spotify/connect'
  )
  await expect(page.getByRole('button', { name: 'Create Spotify playlist' })).toHaveCount(0)
})

// No seeded song has a real Spotify track ID, so the action never calls Spotify.
test('export tab: songs that cannot be sent are listed by name, with no link', async ({ page, seededEvent }) => {
  await seedOneOfEach(seededEvent.eventId)
  await seedSpotifyConnection(seededEvent.djUserId, 'playlist-modify-private')
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/export`)

  await page.getByRole('button', { name: 'Create Spotify playlist' }).click()

  await expect(page.getByText('Nothing could be exported')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Skipped songs' }).getByRole('listitem')).toHaveText([
    'At Last — Etta James',
    'September — Earth, Wind & Fire',
    'Guest Pick — Guest Artist',
  ])
  await expect(page.getByRole('link', { name: 'Open playlist' })).toHaveCount(0)
})
