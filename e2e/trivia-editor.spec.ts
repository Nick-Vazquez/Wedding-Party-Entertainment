import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { seedEvent, teardownEvent, seedQuestion, type SeededEvent } from './helpers/seed'
import { waitForMagicLink } from './helpers/mailpit'

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'

// Each test in this file does its own magic-link login against the same local
// Supabase/mailpit stack. Running them concurrently (the default under
// fullyParallel) causes genuinely flaky otp_expired failures — several
// simultaneous signInWithOtp + verify round trips appear to blow past the
// local GoTrue OTP's expiry under load. Serializing this file's tests avoids
// that without weakening any assertion.
test.describe.configure({ mode: 'serial' })

// Duplicated from e2e/trivia.spec.ts:8-19 — that file's own convention is to
// keep this local to each spec rather than sharing it via a helper.
async function loginAsDj(page: Page, email: string): Promise<void> {
  await page.goto('/dj/login')
  await page.getByPlaceholder('you@example.com').fill(email)
  await page.getByRole('button', { name: 'Send magic link' }).click()
  await page.waitForLoadState('networkidle')

  const magicLink = await waitForMagicLink({ baseUrl: MAILPIT_URL, email })
  await page.goto(magicLink)
  await expect(page).toHaveURL(/\/dj$/)
}

// dnd-kit's KeyboardSensor: Space picks the item up, Arrow keys move it, Space
// drops it. Each step is gated on observable state rather than a fixed delay —
// pressing a key before React has committed the previous step silently ends the
// drag with nothing moved. dnd-kit marks the active handle aria-pressed while a
// drag is in flight, and shifts the displaced neighbour once the drop target is
// resolved. (DOM order itself only changes on drop.)
async function keyboardMoveDown(page: Page, handleIndex: number): Promise<void> {
  const handle = page.getByRole('button', { name: 'Reorder question' }).nth(handleIndex)
  await handle.focus()
  await page.keyboard.press('Space')
  await expect(handle).toHaveAttribute('aria-pressed', 'true')
  // KeyboardSensor adds its keydown listener in a setTimeout after pickup, which
  // can run after aria-pressed appears; an arrow pressed before then is lost.
  // Nothing observable marks it, but a timeout queued now fires after that one.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))

  await page.keyboard.press('ArrowDown')
  // Gate on the DISPLACED NEIGHBOUR's transform, not the dragged row's. The
  // dragged row follows the keyboard sensor's coordinates and so translates a
  // render earlier than DndContext resolves `over` — dropping at that point
  // ends the drag with over === active and nothing moves. The neighbour only
  // shifts once `over` is resolved, which is exactly the state drop needs.
  const displaced = page.getByRole('button', { name: 'Reorder question' }).nth(handleIndex + 1)
  await expect(displaced.locator('xpath=..')).toHaveAttribute(
    'style',
    /translate3d\(0px, -?[1-9][\d.]*px/
  )

  await page.keyboard.press('Space')
  await expect(handle).not.toHaveAttribute('aria-pressed', 'true')
}

test.describe('trivia question editor: happy path', () => {
  test('DJ can create, edit, delete trivia questions', async ({ page, seededEvent }) => {
    await loginAsDj(page, seededEvent.djEmail)
    await page.goto(`/dj/${seededEvent.eventId}/trivia`)

    // Uncheck autosave so the form's own Save/"Add question" button is enabled
    // and clicks are deterministic — no arbitrary waits needed.
    await page.getByLabel('Autosave').uncheck()

    // Create question 1.
    await page.getByRole('button', { name: '+ New question' }).click()
    await page.getByLabel('Question', { exact: true }).fill('2+2?')
    await page.getByPlaceholder('Choice 1').fill('3')
    await page.getByPlaceholder('Choice 2').fill('4')
    await page.getByRole('radio', { name: 'Mark choice 2 correct' }).check()
    await page.getByRole('button', { name: 'Add question' }).click()
    await expect(page.getByRole('button', { name: '2+2?' })).toBeVisible()

    // Edit question 1.
    await page.getByRole('button', { name: '2+2?' }).click()
    await page.getByLabel('Question', { exact: true }).fill('2+2=?')
    await page.getByRole('button', { name: 'Save', exact: true }).last().click()
    await expect(page.getByRole('button', { name: '2+2=?' })).toBeVisible()
    await expect(page.getByRole('button', { name: '2+2?', exact: true })).toHaveCount(0)

    // Create question 2, so delete has a second row to leave behind.
    await page.getByRole('button', { name: '+ New question' }).click()
    await page.getByLabel('Question', { exact: true }).fill('Capital of France?')
    await page.getByPlaceholder('Choice 1').fill('Paris')
    await page.getByPlaceholder('Choice 2').fill('London')
    await page.getByRole('radio', { name: 'Mark choice 1 correct' }).check()
    await page.getByRole('button', { name: 'Add question' }).click()
    await expect(page.getByRole('button', { name: 'Capital of France?' })).toBeVisible()

    // Delete question 1 via its row's delete button + confirm dialog.
    const row = page.getByRole('button', { name: '2+2=?', exact: true }).locator('xpath=..')
    await row.getByRole('button', { name: 'Delete question' }).click()

    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('2+2=?', { exact: true })).toBeVisible()

    await dialog.getByRole('button', { name: 'Delete' }).click()

    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('button', { name: '2+2=?', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Capital of France?' })).toBeVisible()
  })
})

test.describe('trivia question editor: stale autosave write across a question switch', () => {
  let seeded: SeededEvent

  test.afterEach(async () => {
    if (seeded) await teardownEvent(seeded)
  })

  test('switching questions before the debounce fires does not misdirect the write', async ({ page }) => {
    seeded = await seedEvent()
    await seedQuestion(seeded.eventId, 0, 'Question A', ['A1', 'A2'], 0)
    await seedQuestion(seeded.eventId, 1, 'Question B', ['B1', 'B2'], 0)

    await loginAsDj(page, seeded.djEmail)
    await page.goto(`/dj/${seeded.eventId}/trivia`)

    // Autosave stays ON (default) — this test is specifically about the
    // autosave debounce path, not the explicit-save path.
    await expect(page.getByLabel('Autosave')).toBeChecked()

    // Question A is selected by default (first question). Type an edit, then
    // immediately switch to B before the ~1s debounce can fire.
    await page.getByRole('button', { name: 'Question A' }).click()
    await page.getByLabel('Question', { exact: true }).fill('Question A EDITED')
    await page.getByRole('button', { name: 'Question B' }).click()

    // Let the flushed write land, plus a full debounce window on top, so any
    // stray write scheduled against B would also have fired by now.
    await page.waitForTimeout(1500)

    await page.reload()

    // I1: switching away FLUSHES the pending edit rather than discarding it, so
    // A must now carry the edited text...
    await expect(page.getByRole('button', { name: 'Question A EDITED', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Question A', exact: true })).toHaveCount(0)
    // ...and the original point of this test still holds: the write went to A,
    // not to whatever happened to be selected when the debounce elapsed.
    await expect(page.getByRole('button', { name: 'Question B', exact: true })).toBeVisible()
  })
})

test.describe('trivia question editor: reorder', () => {
  let seeded: SeededEvent

  test.afterEach(async () => {
    if (seeded) await teardownEvent(seeded)
  })

  // Regression test for the reorder bug: reordering used to issue one
  // supabase-js update per row, i.e. one transaction per row, so swapping any
  // two questions hit a duplicate-key violation on (event_id, "order") and the
  // client rolled the optimistic move back. Moving the FIRST question down one
  // slot is exactly that two-row swap, so this test fails against the old
  // implementation and passes against the single-statement RPC.
  //
  // Driven by dnd-kit's KeyboardSensor (already wired in QuestionList) rather
  // than real mouse drags, which are notoriously flaky under Playwright:
  // focus the handle, Space to pick up, ArrowDown to move, Space to drop.
  test('reordering questions persists across a reload', async ({ page }) => {
    seeded = await seedEvent()
    await seedQuestion(seeded.eventId, 0, 'Question A', ['A1', 'A2'], 0)
    await seedQuestion(seeded.eventId, 1, 'Question B', ['B1', 'B2'], 0)
    await seedQuestion(seeded.eventId, 2, 'Question C', ['C1', 'C2'], 0)

    await loginAsDj(page, seeded.djEmail)
    await page.goto(`/dj/${seeded.eventId}/trivia`)

    // The question rows' select buttons are the only aria-pressed buttons on
    // the page, so this locator is the list's DOM order. The :not() excludes the
    // drag handles, which dnd-kit marks aria-pressed while a drag is active.
    const rows = page.locator('button[aria-pressed]:not([aria-roledescription])')
    await expect(rows).toHaveText(['Question A', 'Question B', 'Question C'])

    const reorderResponse = page.waitForResponse(
      (res) => res.url().includes('/trivia/questions/reorder') && res.request().method() === 'PATCH'
    )

    await keyboardMoveDown(page, 0)

    await expect(rows).toHaveText(['Question B', 'Question A', 'Question C'])
    expect((await reorderResponse).ok()).toBe(true)

    await page.reload()

    await expect(rows).toHaveText([
      'Question B',
      'Question A',
      'Question C',
    ])
  })

  test('a failing reorder reverts the list and surfaces an error', async ({ page }) => {
    seeded = await seedEvent()
    await seedQuestion(seeded.eventId, 0, 'Question A', ['A1', 'A2'], 0)
    await seedQuestion(seeded.eventId, 1, 'Question B', ['B1', 'B2'], 0)

    await loginAsDj(page, seeded.djEmail)

    await page.route('**/trivia/questions/reorder', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"BOOM"}' })
    )

    await page.goto(`/dj/${seeded.eventId}/trivia`)

    const rows = page.locator('button[aria-pressed]:not([aria-roledescription])')
    await expect(rows).toHaveText(['Question A', 'Question B'])

    await keyboardMoveDown(page, 0)

    await expect(page.getByText('Could not save the new question order.')).toBeVisible()
    await expect(rows).toHaveText(['Question A', 'Question B'])
  })
})

test.describe('trivia question editor: duplicate-row race on a slow create', () => {
  test('a slow create POST followed by a further edit does not create a duplicate row', async ({
    page,
    seededEvent,
  }) => {
    await loginAsDj(page, seededEvent.djEmail)

    let createPostCount = 0
    await page.route('**/api/dj/*/trivia/questions', async (route) => {
      if (route.request().method() === 'POST') {
        createPostCount += 1
        await new Promise((r) => setTimeout(r, 2000))
        await route.continue()
      } else {
        await route.continue()
      }
    })

    await page.goto(`/dj/${seededEvent.eventId}/trivia`)

    // Autosave stays ON (default) — the race only exists on the autosave path.
    await page.getByRole('button', { name: '+ New question' }).click()
    await page.getByLabel('Question', { exact: true }).fill('Race condition question')
    await page.getByPlaceholder('Choice 1').fill('1')
    await page.getByPlaceholder('Choice 2').fill('2')
    await page.getByRole('radio', { name: 'Mark choice 1 correct' }).check()

    // Wait for the debounce to fire the (now-delayed) create POST.
    const postRequest = await page.waitForRequest(
      (req) => req.url().includes('/trivia/questions') && req.method() === 'POST'
    )
    expect(postRequest).toBeTruthy()

    // While that create is still in flight, type one more change into the
    // still-open draft — this must NOT trigger a second POST.
    await page.getByLabel('Question', { exact: true }).fill('Race condition question!')

    // Wait for the delayed create to resolve, then give the follow-up
    // PATCH (scheduled once isSaving flips back to false) time to settle.
    await page.waitForResponse(
      (res) => res.url().includes('/trivia/questions') && res.request().method() === 'POST'
    )
    await page.waitForTimeout(3000)

    await page.reload()

    expect(createPostCount).toBe(1)
    await expect(page.getByRole('button', { name: /^Race condition question!?$/ })).toHaveCount(1)
  })
})
