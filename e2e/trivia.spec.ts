import type { Browser, BrowserContext, Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import {
  seedEvent,
  teardownEvent,
  seedQuestion,
  sessionIdForEvent,
  type SeededEvent,
  type SeededQuestion,
} from './helpers/seed'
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
  let djContext: BrowserContext
  let djPage: Page
  let guestContext: BrowserContext
  let guestPage: Page

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    seeded = await seedEvent({ tableCount: 2 })
    await seedQuestion(seeded.eventId, 0, 'What is 2+2?', ['3', '4', '5'], 1)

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
    await expect(djPage.getByRole('heading', { name: 'Trivia', level: 1 })).toBeVisible()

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

    await djPage.getByRole('button', { name: 'Start trivia' }).click()
    await expect(djPage.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible()
    await expect(djPage.getByRole('main').getByText('What is 2+2?', { exact: true })).toBeVisible()

    // Realtime push from the DJ's session UPDATE flips the guest's already-open,
    // already-subscribed page to the live question — no reload.
    await expect(guestPage.getByRole('heading', { name: 'What is 2+2?' })).toBeVisible()

    // Guest picks the wrong choice (index 0, '3'); correct is index 1, '4'.
    await guestPage.getByRole('button', { name: '3', exact: true }).click()
    await expect(guestPage.getByText('Answer submitted!')).toBeVisible()
    // The pick stays changeable until the DJ reveals.
    await expect(guestPage.getByRole('button', { name: '4', exact: true })).toBeEnabled()

    await djPage.getByRole('button', { name: 'Reveal answer' }).click()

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

// Doc 04: one primary button walks start → reveal → next; Previous, Skip and the
// question list step out of the sequence. The default viewport (1280px) is the wide
// tier, where the question list is a rail; the last test switches to phone.
test.describe('trivia: host controls', () => {
  test.describe.configure({ mode: 'serial' })

  let seeded: SeededEvent
  let questions: SeededQuestion[]
  let djContext: BrowserContext
  let djPage: Page
  let guestContext: BrowserContext
  let guestPage: Page

  const button = (name: string) => djPage.getByRole('button', { name, exact: true })
  const answered = () => djPage.getByRole('list', { name: 'Answered tables' }).getByRole('listitem')
  const questionRow = (n: number) => djPage.getByRole('list', { name: 'Questions' }).getByRole('listitem').nth(n - 1)

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    seeded = await seedEvent({ tableCount: 2 })
    questions = [
      await seedQuestion(seeded.eventId, 0, 'Capital of France?', ['Paris', 'Rome'], 0),
      await seedQuestion(seeded.eventId, 1, 'Largest planet?', ['Mars', 'Jupiter'], 1),
      await seedQuestion(seeded.eventId, 2, 'Fastest land animal?', ['Cheetah', 'Horse'], 0),
    ]

    djContext = await browser.newContext()
    djPage = await djContext.newPage()
    guestContext = await browser.newContext()
    guestPage = await guestContext.newPage()

    await loginAsDj(djPage, seeded.djEmail)
    await djPage.goto(`/dj/${seeded.eventId}/session`)
    await expect(djPage.getByRole('heading', { name: 'Trivia', level: 1 })).toBeVisible()

    await guestPage.goto(`/play/${seeded.joinCode}`)
    await guestPage.getByRole('button', { name: seeded.tables[0].label }).click()
    await expect(guestPage.getByText("You're in! Hang tight", { exact: false })).toBeVisible()
  })

  test.afterAll(async () => {
    await djContext?.close()
    await guestContext?.close()
    if (seeded) await teardownEvent(seeded)
  })

  test('the primary walks start → reveal → next, and the tally shows only answered tables', async () => {
    await expect(button('Previous')).toBeDisabled()
    await expect(button('Skip')).toBeDisabled()
    await button('Start trivia').click()
    await expect(djPage.getByRole('heading', { name: 'Question 1 of 3' })).toBeVisible()
    await expect(djPage.getByText('0 / 2 tables answered')).toBeVisible()

    await expect(guestPage.getByRole('heading', { name: 'Capital of France?' })).toBeVisible()
    await guestPage.getByRole('button', { name: 'Paris', exact: true }).click()
    await expect(guestPage.getByText('Answer submitted!')).toBeVisible()

    await expect(djPage.getByText('1 / 2 tables answered')).toBeVisible()
    await expect(answered()).toHaveCount(1)
    await expect(djPage.getByRole('listitem', { name: 'Table 1, answered' })).toBeVisible()

    await button('Reveal answer').click()
    await expect(djPage.getByRole('listitem', { name: 'Table 1, correct' })).toBeVisible()
    await expect(djPage.getByText('Answer revealed')).toBeVisible()

    await button('Next question').click()
    await expect(djPage.getByRole('heading', { name: 'Question 2 of 3' })).toBeVisible()
    await expect(button('Reveal answer')).toBeVisible()
    await expect(djPage.getByText('0 / 2 tables answered')).toBeVisible()
    await expect(guestPage.getByRole('heading', { name: 'Largest planet?' })).toBeVisible()
  })

  test('skip leaves the question unrevealed and the list shows it as skipped', async () => {
    await button('Skip').click()
    await expect(djPage.getByRole('heading', { name: 'Question 3 of 3' })).toBeVisible()
    await expect(button('Reveal answer')).toBeVisible()
    await expect(button('Skip')).toBeDisabled()

    await expect(questionRow(1)).toContainText('Revealed ✓')
    await expect(questionRow(2)).toContainText('Skipped')
    await expect(questionRow(3)).toContainText('Current')

    // The skipped question's answer key stays private.
    expect((await guestPage.request.get(`/api/questions/${questions[1].id}/correct-answer`)).ok()).toBe(false)
  })

  test('previous onto a revealed question lands view-only, and the guest cannot change their vote', async () => {
    await button('Previous').click()
    await expect(djPage.getByRole('heading', { name: 'Question 2 of 3' })).toBeVisible()
    // Unrevealed, so it reopens for answers.
    await expect(button('Reveal answer')).toBeVisible()

    await button('Previous').click()
    await expect(djPage.getByRole('heading', { name: 'Question 1 of 3' })).toBeVisible()
    await expect(djPage.getByText('Answer revealed')).toBeVisible()
    await expect(button('Next question')).toBeVisible()
    await expect(djPage.getByRole('listitem', { name: 'Table 1, correct' })).toBeVisible()

    await expect(guestPage.getByRole('heading', { name: 'Capital of France?' })).toBeVisible()
    await expect(guestPage.getByText(/Correct! The correct answer was option 1\./)).toBeVisible()
    await expect(guestPage.getByRole('button', { name: 'Paris', exact: true })).toBeDisabled()
    await expect(guestPage.getByRole('button', { name: 'Rome', exact: true })).toBeDisabled()

    const vote = await guestPage.request.post('/api/answers', {
      data: {
        sessionId: await sessionIdForEvent(seeded.eventId),
        questionId: questions[0].id,
        tableId: seeded.tables[0].id,
        voterId: crypto.randomUUID(),
        choiceIndex: 1,
      },
    })
    expect(vote.status()).toBe(409)
  })

  test('on phone the question list is a sheet, and picking a row goes there', async () => {
    await djPage.setViewportSize({ width: 390, height: 844 })
    await button('Questions').click()
    const sheet = djPage.getByRole('dialog', { name: 'Questions' })
    await expect(sheet).toBeVisible()
    await sheet.getByRole('button', { name: /Fastest land animal\?/ }).click()
    await expect(sheet).toBeHidden()
    await expect(djPage.getByRole('heading', { name: 'Question 3 of 3' })).toBeVisible()
    await expect(guestPage.getByRole('heading', { name: 'Fastest land animal?' })).toBeVisible()
  })
})
