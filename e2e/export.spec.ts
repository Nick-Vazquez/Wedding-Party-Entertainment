import { test, expect } from './helpers/fixtures'
import { loginAsDj } from './helpers/djLogin'
import {
  seedEvent,
  teardownEvent,
  seedEventSong,
  seedPreEventRequest,
  seedRunOfShowItem,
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
