// A7: ending the event, the public and private recap, and the routes that close.
import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import {
  seedQuestion,
  seedSession,
  seedSongRequest,
  setQuestionRevealed,
  setSessionStatus,
  updateSeededEvent,
} from './helpers/seed'
import { loginAsDj } from './helpers/djLogin'

const HOUR = 60 * 60 * 1000

const track = (title: string) => ({
  provider: 'spotify',
  providerTrackId: title,
  title,
  artist: 'A',
  albumArtUrl: null,
  isrc: null,
})

async function endEvent(dj: Page, eventId: string) {
  await dj.goto(`/dj/${eventId}/details`)
  await dj.getByRole('button', { name: 'End event' }).click()
  await expect(dj.getByRole('button', { name: 'Reopen' })).toBeVisible()
}

test('ending switches open pages, shows the recap and refuses new input; reopening undoes it', async ({
  page,
  browser,
  seededEvent,
}) => {
  const { joinCode, eventId, djEmail, tables } = seededEvent
  await updateSeededEvent(eventId, { enabled_apps: ['trivia', 'song_requests'] })
  const question = await seedQuestion(eventId, 1, 'Q?', ['a', 'b'], 0)
  const session = await seedSession(eventId, question.id)
  const answer = {
    sessionId: session.id,
    questionId: question.id,
    tableId: tables[0].id,
    voterId: randomUUID(),
    choiceIndex: 0,
  }

  const title = `recap song ${randomUUID()}`
  const voterId = randomUUID()
  const requested = await page.request.post('/api/requests', {
    data: { eventId, voterId, requester: { name: 'Ellen' }, track: track(title) },
  })
  expect(requested.ok()).toBe(true)
  const { id: pendingId } = await seedSongRequest(eventId, { id: 'other', title: 'other song', artist: 'B' })

  await page.goto(`/event/${joinCode}`)
  await expect(page.getByRole('link', { name: 'Play trivia', includeHidden: true })).toBeAttached()
  const play = await browser.newPage()
  await play.goto(`/play/${joinCode}`)
  const requests = await browser.newPage()
  await requests.goto(`/requests/${joinCode}`)
  await expect(requests.getByText(title)).toBeVisible()
  const display = await browser.newPage()
  await display.goto(`/display/${joinCode}`)

  const dj = await browser.newPage()
  await loginAsDj(dj, djEmail)
  expect((await page.request.post('/api/answers', { data: answer })).ok()).toBe(true)
  await setSessionStatus(session.id, 'revealed')
  const reveal = await dj.request.post(`/api/sessions/${session.id}/reveal`)
  expect(reveal.ok()).toBe(true)
  await setSessionStatus(session.id, 'running')
  await endEvent(dj, eventId)

  // No reloads from here.
  await expect(page.getByRole('heading', { name: 'Final trivia standings' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Most-voted request' })).toBeVisible()
  await expect(page.getByText(title)).toBeVisible()
  await expect(page.getByText('requested by')).toHaveCount(0)
  // Nothing was marked played, so that section is hidden.
  await expect(page.getByRole('heading', { name: 'Requested songs played' })).toHaveCount(0)
  for (const guest of [play, requests]) {
    await expect(guest.getByText('This event is over.')).toBeVisible()
    await expect(guest.getByRole('link', { name: 'Back to the event page' })).toHaveAttribute('href', `/event/${joinCode}`)
  }
  await expect(display.getByRole('heading', { name: `e2e event ${joinCode}` })).toBeVisible()
  await expect(display.getByAltText('QR code to join')).toHaveCount(0)
  await expect(display.getByText('Join code')).toHaveCount(0)

  const refusedRequest = await page.request.post('/api/requests', {
    data: { eventId, voterId, requester: null, track: track('too late') },
  })
  expect(refusedRequest.status()).toBe(409)
  const refusedVote = await page.request.post(`/api/requests/${pendingId}/vote`, { data: { voterId } })
  expect(refusedVote.status()).toBe(409)
  // The session is still running and (0059) the question must be unrevealed, so only
  // the end can refuse this.
  await setQuestionRevealed(question.id, false)
  const refusedAnswer = await page.request.post('/api/answers', { data: { ...answer, voterId: randomUUID() } })
  expect(refusedAnswer.status()).toBe(409)

  await dj.getByRole('button', { name: 'Reopen' }).click()
  await expect(page.getByRole('link', { name: 'Play trivia', includeHidden: true })).toBeAttached()
  await expect(requests.getByText(title)).toBeVisible()
  expect((await page.request.post('/api/answers', { data: { ...answer, voterId: randomUUID() } })).ok()).toBe(true)

  for (const other of [play, requests, display, dj]) await other.close()
})

test('an event ends by itself 12 hours after the start, until reopened', async ({ page, browser, seededEvent }) => {
  const { joinCode, eventId, djEmail } = seededEvent
  await updateSeededEvent(eventId, {
    starts_at: new Date(Date.now() - 12 * HOUR + 8000).toISOString(),
    timezone: 'UTC',
  })
  await page.goto(`/event/${joinCode}`)
  await expect(page.getByRole('link', { name: 'Live display', includeHidden: true })).toBeAttached()
  await expect(page.getByRole('link', { name: 'Live display', includeHidden: true })).toHaveCount(0, { timeout: 20_000 })
  await expect(page.getByRole('heading', { name: `e2e event ${joinCode}` })).toBeVisible()

  const dj = await browser.newPage()
  await loginAsDj(dj, djEmail)
  await dj.goto(`/dj/${eventId}/details`)
  await dj.getByRole('button', { name: 'Reopen' }).click()
  await expect(page.getByRole('link', { name: 'Live display', includeHidden: true })).toBeAttached()
  await dj.close()
})

test('a private recap shows a thank-you card and needs its URL and password', async ({
  page,
  browser,
  seededEvent,
}) => {
  const { joinCode, eventId, djEmail } = seededEvent
  await updateSeededEvent(eventId, { enabled_apps: ['song_requests'] })
  const title = `private song ${randomUUID()}`
  await page.request.post('/api/requests', {
    data: { eventId, voterId: randomUUID(), requester: null, track: track(title) },
  })

  const dj = await browser.newPage()
  await loginAsDj(dj, djEmail)
  await dj.goto(`/dj/${eventId}/export`)
  await dj.getByLabel('Keep recap private').check()
  await dj.getByRole('button', { name: 'Save recap setting' }).click()
  await expect(
    dj.locator('form').filter({ has: dj.getByRole('button', { name: 'Save recap setting' }) }).getByText('Saved.', { exact: true })
  ).toBeVisible()
  const path = new URL(await dj.getByTestId('recap-url').innerText()).pathname
  const password = await dj.getByTestId('recap-password').innerText()
  expect(path).toMatch(/^\/recap\/[A-Za-z0-9_-]{22}$/)

  await page.goto(path)
  await expect(page.getByText('The recap will be here after the event.')).toBeVisible()
  await endEvent(dj, eventId)
  await expect(page.getByLabel('Password')).toBeVisible()
  // The phase refresh leaves the first load's streamed meta tags beside the new ones.
  await page.reload()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /card=names/)
  expect(await (await page.request.get(path)).text()).not.toContain(title)

  const publicPage = await browser.newPage()
  await publicPage.goto(`/event/${joinCode}`)
  await expect(publicPage.getByText('Thanks for celebrating with us')).toBeVisible()
  const html = await (await publicPage.request.get(`/event/${joinCode}`)).text()
  expect(html).not.toContain(title)
  expect(html).not.toContain('/recap/')

  await page.getByLabel('Password').fill('wrong-password')
  await page.getByRole('button', { name: 'See the recap' }).click()
  await expect(page.getByText('Wrong password.')).toBeVisible()
  await expect(page.getByText(title)).toHaveCount(0)

  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'See the recap' }).click()
  await expect(page.getByText(title)).toBeVisible()
  await page.reload()
  await expect(page.getByText(title)).toBeVisible()

  // A new password voids the remembered pass.
  await dj.goto(`/dj/${eventId}/export`)
  await dj.getByLabel('New password').fill('new-secret')
  await dj.getByRole('button', { name: 'Change password' }).click()
  await expect(dj.getByTestId('recap-password')).toHaveText('new-secret')
  await page.reload()
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible()
  await expect(page.getByText(title)).toHaveCount(0)

  await publicPage.close()
  await dj.close()
})
