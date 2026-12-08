// A8: the "Your night" card, live and on both recaps.
import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { seedGuest, seedQuestion, seedSession, updateSeededEvent } from './helpers/seed'
import { loginAsDj } from './helpers/djLogin'

const track = (title: string) => ({
  provider: 'spotify',
  providerTrackId: title,
  title,
  artist: 'A',
  albumArtUrl: null,
  isrc: null,
})

const card = (page: Page) => page.locator('[data-slot="card"]').filter({ has: page.getByRole('heading', { name: 'Your night' }) })

async function remember(page: Page, eventId: string, state: object) {
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [`guest:${eventId}`, JSON.stringify(state)] as const
  )
}

test('a seated guest with a request sees three lines, which follow the night to the recap', async ({
  page,
  browser,
  seededEvent,
}) => {
  const { joinCode, eventId, djEmail, tables } = seededEvent
  await updateSeededEvent(eventId, { enabled_apps: ['trivia', 'song_requests'] })
  const guest = await seedGuest(eventId, 'Sarah Connor', tables[1].id)
  const question = await seedQuestion(eventId, 1, 'Q?', ['a', 'b'], 0)
  const session = await seedSession(eventId, question.id)
  const voterId = randomUUID()
  await remember(page, eventId, { guestId: guest.id, guestName: 'Sarah Connor', voterId, tableId: null })

  await page.goto(`/event/${joinCode}`)
  await expect(card(page).getByRole('listitem')).toHaveText([`${tables[1].label}Find it`])
  await expect(card(page).getByRole('link', { name: 'Find it' })).toHaveAttribute('href', `/find/${joinCode}`)

  // Anonymous, so only the device ID ties it to this guest. Arrives without a reload.
  const requested = await page.request.post('/api/requests', {
    data: { eventId, voterId, requester: null, track: track(`night ${randomUUID()}`) },
  })
  expect(requested.ok()).toBe(true)
  await expect(card(page).getByText('Your request is #1')).toBeVisible()

  const dj = await browser.newPage()
  await loginAsDj(dj, djEmail)
  const answer = { sessionId: session.id, questionId: question.id, tableId: tables[1].id, voterId, choiceIndex: 0 }
  expect((await page.request.post('/api/answers', { data: answer })).ok()).toBe(true)
  // Unrevealed answers don't rank anyone.
  await expect(card(page).getByRole('listitem')).toHaveCount(2)
  expect((await dj.request.post(`/api/sessions/${session.id}/reveal`)).ok()).toBe(true)
  await expect(card(page).getByText('Your table is #1 in trivia')).toBeVisible()
  await expect(card(page).getByRole('listitem')).toHaveCount(3)

  await dj.goto(`/dj/${eventId}/settings`)
  await dj.getByRole('button', { name: 'End event' }).click()
  await expect(card(page).getByText('Your table finished #1 in trivia')).toBeVisible()
  // Never played, so no request line.
  await expect(card(page).getByRole('listitem')).toHaveText([tables[1].label, 'Your table finished #1 in trivia'])
  await expect(page.getByRole('link', { name: 'Find it' })).toHaveCount(0)
  await dj.close()
})

test('a private recap shows the card only once the password passes', async ({ page, browser, seededEvent }) => {
  const { joinCode, eventId, djEmail, tables } = seededEvent
  const voterId = randomUUID()
  await remember(page, eventId, { guestId: null, guestName: 'Kyle', voterId, tableId: tables[0].id })

  const dj = await browser.newPage()
  await loginAsDj(dj, djEmail)
  await dj.goto(`/dj/${eventId}/settings`)
  await dj.getByLabel('Keep recap private').check()
  await dj.getByRole('button', { name: 'Save recap setting' }).click()
  await expect(
    dj.locator('form').filter({ has: dj.getByRole('button', { name: 'Save recap setting' }) }).getByText('Saved.', { exact: true })
  ).toBeVisible()
  const path = new URL(await dj.getByTestId('recap-url').innerText()).pathname
  const password = await dj.getByTestId('recap-password').innerText()
  await dj.getByRole('button', { name: 'End event' }).click()
  await expect(dj.getByRole('button', { name: 'Reopen' })).toBeVisible()

  await page.goto(`/event/${joinCode}`)
  await expect(page.getByText('Thanks for celebrating with us')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Your night' })).toHaveCount(0)

  await page.goto(path)
  await expect(page.getByLabel('Password')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Your night' })).toHaveCount(0)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'See the recap' }).click()
  await expect(card(page).getByRole('listitem')).toHaveText([tables[0].label])
  await dj.close()
})
