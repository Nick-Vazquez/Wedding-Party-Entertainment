import type { Browser, BrowserContext, Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { seedEvent, teardownEvent, seedQuestion, type SeededEvent, type SeededQuestion } from './helpers/seed'
import { loginAsDj } from './helpers/djLogin'

test.describe('trivia: pre-session state', () => {
  // Uses the seededEvent fixture directly — no DJ interaction at all, so no session
  // row exists yet. getSessionForEvent (C3) returns null and PlayPage renders the
  // waiting message server-side without ever mounting PlayClient.
  test('guest visiting before the DJ starts anything sees the waiting state', async ({ page, seededEvent }) => {
    await page.goto(`/play/${seededEvent.joinCode}`)

    await expect(page.getByText("This event hasn't started yet.", { exact: false })).toBeVisible()
    await expect(page.getByText('Session not found', { exact: false })).toHaveCount(0)
  })
})

// The reveal-loop and reload-recovery scenarios share one DJ session and one guest
// answer across two tests, so they're seeded once via beforeAll/afterAll (directly
// against seed.ts, not the per-test seededEvent fixture) and run serially.
test.describe('trivia: session reveal loop', () => {
  test.describe.configure({ mode: 'serial' })

  let seeded: SeededEvent
  let question: SeededQuestion
  let djContext: BrowserContext
  let djPage: Page
  let guestContext: BrowserContext
  let guestPage: Page

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    seeded = await seedEvent({ tableCount: 2 })
    question = await seedQuestion(seeded.eventId, 0, 'What is 2+2?', ['3', '4', '5'], 1)

    djContext = await browser.newContext()
    djPage = await djContext.newPage()
    guestContext = await browser.newContext()
    guestPage = await guestContext.newPage()

    await loginAsDj(djPage, seeded.djEmail)

    // Visiting the session-control page calls getOrCreateSession, which inserts the
    // 'pending' session row. The guest page must load *after* this so a session
    // already exists and PlayClient actually mounts (and subscribes to realtime)
    // instead of PlayPage short-circuiting to the static waiting message.
    await djPage.goto(`/dj/${seeded.eventId}/session`)
    await expect(djPage.getByRole('heading', { name: /^Session:/ })).toBeVisible()

    await guestPage.goto(`/play/${seeded.joinCode}`)
  })

  test.afterAll(async () => {
    await djContext?.close()
    await guestContext?.close()
    if (seeded) await teardownEvent(seeded)
  })

  test('DJ starts the session, guest answers, DJ reveals — guest keeps their pick visible', async () => {
    // Guest picks a table first; PlayClient gates everything else behind this,
    // regardless of session status.
    await expect(guestPage.getByText('Pick your table')).toBeVisible()
    await guestPage.getByRole('button', { name: seeded.tables[0].label }).click()

    // Session is still 'pending' at this point — PlayClient's own waiting branch.
    await expect(guestPage.getByText("You're in! Hang tight", { exact: false })).toBeVisible()

    await djPage.getByRole('button', { name: 'Next question' }).click()
    await expect(djPage.getByText('Current question: What is 2+2?')).toBeVisible()

    // Realtime push from the DJ's session UPDATE flips the guest's already-open,
    // already-subscribed page to the live question — no reload.
    await expect(guestPage.getByRole('heading', { name: 'What is 2+2?' })).toBeVisible()

    // Guest picks the wrong choice (index 0, '3'); correct is index 1, '4'.
    await guestPage.getByRole('button', { name: '3', exact: true }).click()
    await expect(guestPage.getByText('Answer submitted!')).toBeVisible()
    // The pick stays changeable until the DJ reveals.
    await expect(guestPage.getByRole('button', { name: '4', exact: true })).toBeEnabled()

    await djPage.getByRole('button', { name: 'Reveal' }).click()

    await expect(guestPage.getByText(/Wrong! The correct answer was option 2\./)).toBeVisible()
    await expect(guestPage.getByRole('button', { name: '3', exact: true })).toBeDisabled()
    await expect(guestPage.getByRole('button', { name: '4', exact: true })).toBeDisabled()
  })

  test('reloading the guest page after reveal recovers the result, not the waiting state', async () => {
    await guestPage.reload()

    // Recovered via the persisted questions.revealed_at flag (I3) plus a fetch to
    // the public /api/questions/:id/correct-answer endpoint — not re-asking the
    // question and not stuck on "waiting for the DJ".
    await expect(guestPage.getByRole('heading', { name: 'What is 2+2?' })).toBeVisible()
    await expect(guestPage.getByText("You're in! Hang tight", { exact: false })).toHaveCount(0)
    // The vote is stored per phone, so a fresh mount still knows the pick.
    await expect(guestPage.getByText(/Wrong! The correct answer was option 2\./)).toBeVisible()
    await expect(guestPage.getByText('← your pick')).toBeVisible()
  })
})
