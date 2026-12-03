import type { Browser, BrowserContext, Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { seedEvent, teardownEvent, seedQuestion, type SeededEvent, type SeededQuestion } from './helpers/seed'
import { waitForMagicLink } from './helpers/mailpit'

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'

async function loginAsDj(page: Page, email: string): Promise<void> {
  await page.goto('/dj/login')
  await page.getByPlaceholder('you@example.com').fill(email)
  await page.getByRole('button', { name: 'Send magic link' }).click()
  // Same race as e2e/dj-login.spec.ts: wait for the server action's fetch to
  // settle before polling mailpit, or the one-time-token row may not be committed yet.
  await page.waitForLoadState('networkidle')

  const magicLink = await waitForMagicLink({ baseUrl: MAILPIT_URL, email })
  await page.goto(magicLink)
  await expect(page).toHaveURL(/\/dj$/)
}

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
    await expect(guestPage.getByRole('button', { name: '3', exact: true })).toBeDisabled()
    await expect(guestPage.getByRole('button', { name: '4', exact: true })).toBeDisabled()

    await djPage.getByRole('button', { name: 'Reveal' }).click()

    // Reveal arrives as a session UPDATE with the SAME current_question_id, so
    // PlayClient's realtime handler must not clear selectedChoice/submitError — the
    // "Wrong!" branch (vs. the "you didn't answer" branch) is the direct evidence
    // that the guest's own pick survived the reveal instead of being reset to null.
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
    await expect(guestPage.getByText(/the correct answer was option 2\./)).toBeVisible()
    await expect(guestPage.getByText("You're in! Hang tight", { exact: false })).toHaveCount(0)

    // Note: selectedChoice is local React state only, never persisted — on a fresh
    // mount the guest's own prior pick is NOT recovered, so this renders the "you
    // didn't answer this one" branch rather than "Wrong!" even though they did
    // answer pre-reload. Asserted loosely above (shared "option 2" substring) since
    // that's the actual, current app behavior, not a bug this test is chartered to catch.
  })
})
