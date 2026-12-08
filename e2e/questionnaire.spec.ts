import { createClient } from '@supabase/supabase-js'
import type { Locator, Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import {
  eventSongRows,
  questionnaireState,
  runOfShowRows,
  seedDjProfile,
  seedEvent,
  seedEventSong,
  seedQuestionnaire,
  seedRunOfShowItem,
  setQuestionnaireAnswers,
  teardownEvent,
} from './helpers/seed'
import { fingerprintAnswer } from '../lib/domain/questionnaireApply'
import { loginAsDj } from './helpers/djLogin'

// dnd-kit KeyboardSensor; same gating as e2e/run-of-show.spec.ts.
async function keyboardMoveUp(page: Page, title: string, above: string) {
  const row = (t: string) => page.getByRole('list', { name: 'Questions' }).locator(':scope > li').filter({ hasText: t }).first()
  const handle = row(title).getByRole('button', { name: `Reorder ${title}` })
  await handle.focus()
  await page.keyboard.press('Space')
  await expect(handle).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))
  await page.keyboard.press('ArrowUp')
  await expect(row(above)).toHaveAttribute('style', /translate3d\(0px, [1-9][\d.]*px/)
  await page.keyboard.press('Space')
  await expect(handle).not.toHaveAttribute('aria-pressed', 'true')
}

test('DJ questionnaire: drag reorder by keyboard persists; blank title is inline', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/planning/questionnaire`)
  const q = page.getByRole('region', { name: 'Questionnaire' })
  const items = q.getByRole('list', { name: 'Questions' }).locator(':scope > li')
  await q.getByRole('button', { name: 'Standard wedding' }).click()
  await expect(items).toHaveCount(18)

  const saved = page.waitForResponse((r) => r.url().endsWith('/questionnaire') && r.request().method() === 'PATCH')
  await keyboardMoveUp(page, 'Songs to never play', 'Songs we must hear')
  expect((await saved).ok()).toBe(true)
  await expect(items.nth(14)).toContainText('Songs to never play')
  await page.reload()
  const q2 = page.getByRole('region', { name: 'Questionnaire' })
  const after = q2.getByRole('list', { name: 'Questions' }).locator(':scope > li')
  await expect(after.nth(14)).toContainText('Songs to never play')
  await expect(after.nth(15)).toContainText('Songs we must hear')

  // A blank title shows inline validation, not a request error.
  await q2.getByLabel('Title').fill('')
  await q2.getByLabel('Title').blur()
  await expect(page.getByText('A title is required.')).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: 'Not saved' })).toHaveCount(0)
})

test('questionnaire API: validation, no-replace conflict, and cross-DJ isolation', async ({ page, browser, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  const url = `/api/dj/${seededEvent.eventId}/questionnaire`
  const put = (data: unknown) => page.request.put(url, { data })

  expect((await put({ template: 'standard' })).status()).toBe(200)
  expect((await page.request.patch(url, { data: { questions: [{ id: 'x', type: 'nope', label: 'Bad' }] } })).status()).toBe(400)
  expect((await page.request.patch(url, { data: { title: '' } })).status()).toBe(400)
  const conflict = await put({ template: 'standard' })
  expect(conflict.status()).toBe(409)
  expect(await conflict.json()).toEqual({ error: 'HAS_QUESTIONS' })

  // Replacing clears answers and the submitted state in the same write.
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const stamp = new Date().toISOString()
  await db
    .from('questionnaires')
    .update({ answers: { someQuestion: 'x' }, applied_answers: { someQuestion: 'x' }, submitted_at: stamp, answers_updated_at: stamp })
    .eq('event_id', seededEvent.eventId)
  expect((await put({ template: 'standard', replace: true })).status()).toBe(200)
  const { data: row } = await db
    .from('questionnaires')
    .select('answers, applied_answers, submitted_at, answers_updated_at')
    .eq('event_id', seededEvent.eventId)
    .single()
  expect(row).toEqual({ answers: {}, applied_answers: {}, submitted_at: null, answers_updated_at: null })

  const other = await seedEvent({ tableCount: 1 })
  const ctx = await browser.newContext()
  try {
    const page2 = await ctx.newPage()
    await loginAsDj(page2, other.djEmail)
    expect((await page2.request.patch(url, { data: { title: 'Hijacked' } })).status()).toBe(404)
    expect((await page2.request.put(url, { data: { template: 'standard', replace: true } })).status()).toBe(404)
    expect((await page2.request.post(`${url}/template`, { data: { name: 'x' } })).status()).toBe(404)
  } finally {
    await ctx.close()
    await teardownEvent(other)
  }
  await page.goto(`/dj/${seededEvent.eventId}/planning/questionnaire`)
  const q = page.getByRole('region', { name: 'Questionnaire' })
  await expect(q.getByLabel('Title')).toHaveValue('Plan your music')
  await expect(q.getByRole('list', { name: 'Questions' }).locator(':scope > li')).toHaveCount(18)
})

test('DJ questionnaire: template, edit, reorder, link shown once, regenerate confirm', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/planning/questionnaire`)
  const q = page.getByRole('region', { name: 'Questionnaire' })
  const items = q.getByRole('list', { name: 'Questions' }).locator(':scope > li')

  await q.getByRole('button', { name: 'Standard wedding' }).click()
  await expect(items).toHaveCount(18)
  await expect(q.getByLabel('Title')).toHaveValue('Plan your music')

  // No run of show yet: every moment-bound question warns.
  await expect(items.filter({ hasText: 'Grand entrance song' })).toContainText('No matching moment in the run of show.')
  await expect(q.getByText('No matching moment in the run of show.')).toHaveCount(8)

  // Delete the last-dance question.
  // Delete lives in the open editor (S4); the question has no answer, so no confirmation.
  await q.getByRole('button', { name: 'Edit Last dance song' }).click()
  const del = page.waitForResponse((r) => r.url().endsWith('/questionnaire') && r.request().method() === 'PATCH')
  await q.getByRole('button', { name: 'Delete Last dance song' }).click()
  expect((await del).ok()).toBe(true)
  await expect(items).toHaveCount(17)
  await expect(q.getByText('Last dance song')).toHaveCount(0)

  // Add a single choice with two options, then drag it up.
  await q.getByLabel('Question type').selectOption('single_choice')
  await q.getByRole('button', { name: 'Add question' }).click()
  await expect(items).toHaveCount(18)
  await expect(q.getByLabel('Option 1', { exact: true })).toHaveValue('Option 1')
  await expect(q.getByLabel('Option 2', { exact: true })).toHaveValue('Option 2')
  await expect(items.last()).toContainText('New question')
  const above = (await items.nth(16).getByRole('button', { name: /^Reorder / }).getAttribute('aria-label'))!.replace(/^Reorder /, '')
  const move = page.waitForResponse((r) => r.url().endsWith('/questionnaire') && r.request().method() === 'PATCH')
  await keyboardMoveUp(page, 'New question', above)
  expect((await move).ok()).toBe(true)
  await expect(items.nth(16)).toContainText('New question')

  // Link: full URL once, with a copy button.
  await q.getByRole('button', { name: 'Create link' }).click()
  const url = q.getByTestId('plan-url')
  await expect(url).toContainText('/plan/')
  await expect(q.getByRole('button', { name: 'Copy link' })).toBeVisible()
  const full = (await url.textContent())!

  // After a reload only the status and controls remain; edits persisted.
  await page.reload()
  const q2 = page.getByRole('region', { name: 'Questionnaire' })
  await expect(q2.getByText(/^Link created/)).toBeVisible()
  await expect(q2.getByRole('button', { name: 'Regenerate link' })).toBeVisible()
  await expect(q2.getByRole('button', { name: 'Turn off link' })).toBeVisible()
  await expect(q2.getByTestId('plan-url')).toHaveCount(0)
  await expect(q2.getByRole('button', { name: 'Copy link' })).toHaveCount(0)
  await expect(page.getByText(full)).toHaveCount(0)
  await expect(q2.getByRole('list', { name: 'Questions' }).locator(':scope > li')).toHaveCount(18)

  // Regenerate asks first; cancel changes nothing.
  await q2.getByRole('button', { name: 'Regenerate link' }).click()
  await expect(q2.getByText('The old link will stop working.')).toBeVisible()
  await q2.getByRole('button', { name: 'Cancel' }).click()
  await expect(q2.getByTestId('plan-url')).toHaveCount(0)
  await q2.getByRole('button', { name: 'Regenerate link' }).click()
  await q2.getByRole('button', { name: 'Regenerate', exact: true }).click()
  await expect(q2.getByTestId('plan-url')).not.toHaveText(full)

  // Lock toggle and turning the link off.
  await q2.getByRole('button', { name: 'Lock questionnaire' }).click()
  await expect(q2.getByRole('button', { name: 'Unlock questionnaire' })).toBeVisible()
  await q2.getByRole('button', { name: 'Turn off link' }).click()
  await expect(q2.getByRole('button', { name: 'Create link' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Questionnaire' }).getByRole('button', { name: 'Create link' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Questionnaire' }).getByRole('button', { name: 'Unlock questionnaire' })).toBeVisible()
})

// ---- Couple side: /plan/[token], phone-sized ----

const INACTIVE = "This link isn't active. Ask your DJ for a new one."
const LOCKED = 'Your DJ has finalized the plan.'
const PERFECT = {
  provider: 'spotify',
  providerTrackId: 'e2e-perfect',
  title: 'Perfect',
  artist: 'Ed Sheeran',
  albumArtUrl: null,
  isrc: 'GBAHS1700024',
}

const question = (page: Page, name: string | RegExp): Locator => page.getByRole('region', { name })
const isSave = (r: { url(): string; request(): { method(): string } }) =>
  r.url().includes('/api/plan/') && r.request().method() === 'PUT'

async function setVisibility(page: Page, state: 'hidden' | 'visible') {
  await page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s })
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)
}

test.describe('couple planning page', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('fill, autosave survives a reload, required check, then send', async ({ page, seededEvent }) => {
    await seedDjProfile(seededEvent.djUserId, { business_name: 'Night Shift', booking_url: 'https://nightshift.example/book' })
    const { token } = await seedQuestionnaire(seededEvent.eventId)
    await page.route('**/api/music/search*', (route) => route.fulfill({ json: { tracks: [PERFECT] } }))
    await page.goto(`/plan/${token}`)

    await expect(page.getByText(`e2e event ${seededEvent.joinCode}`)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Plan your music' })).toBeVisible()
    const footer = page.getByRole('link', { name: /Music by Night Shift/ })
    await expect(footer).toHaveAttribute('href', 'https://nightshift.example/book')
    await expect(footer).toHaveAttribute('rel', /noreferrer/)

    // Required check names the empty question.
    await page.getByRole('button', { name: 'Send to DJ' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Please answer: Your names' })).toBeVisible()

    const names = question(page, /^Your names/)
    await names.getByRole('button', { name: 'Add person' }).click()
    await names.getByLabel('Name', { exact: true }).fill('Sam Okafor')
    await names.getByLabel('How to say it').fill('oh-KAH-for')
    await names.getByLabel('How to say it').blur()
    await expect(page.getByText('Please answer: Your names')).toHaveCount(0)

    const firstDance = question(page, 'First dance song')
    await firstDance.getByLabel('Song title').fill('Perfect')
    await firstDance.getByRole('button', { name: /Perfect.*Ed Sheeran/ }).click()
    await expect(firstDance.getByTestId('picked-song')).toContainText('Perfect')

    const never = question(page, 'Songs to never play')
    await never.getByLabel('Song title').fill('Shout')
    await never.getByRole('button', { name: 'Manual', exact: true }).click()
    const artist = never.getByLabel('Artist', { exact: true })
    await expect(artist).toBeFocused()
    await expect(never.getByRole('button', { name: 'Add', exact: true })).toBeDisabled()
    await expect(never.getByText("Add the artist to save a song that isn't in the catalog")).toBeVisible()
    await never.getByRole('button', { name: 'Search', exact: true }).click()
    await expect(artist).toBeHidden()
    await expect(never.getByLabel('Song title')).toHaveValue('Shout')
    await never.getByRole('button', { name: 'Manual', exact: true }).click()
    await artist.fill('The Isley Brothers')
    await never.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(never.getByRole('listitem')).toContainText('Shout')

    await expect(page.getByText('Saved', { exact: true })).toBeVisible()
    await page.reload()

    const names2 = question(page, /^Your names/)
    await expect(names2.getByLabel('Name', { exact: true })).toHaveValue('Sam Okafor')
    await expect(names2.getByLabel('How to say it')).toHaveValue('oh-KAH-for')
    await expect(question(page, 'First dance song').getByTestId('picked-song')).toContainText('Perfect')
    await expect(question(page, 'Songs to never play').getByRole('listitem')).toContainText('Shout')

    await page.getByRole('button', { name: 'Send to DJ' }).click()
    await expect(page.getByText('Sent to your DJ')).toBeVisible()
    const state = await questionnaireState(seededEvent.eventId)
    expect(state.submitted_at).not.toBeNull()
    expect(state.answers.about_names).toEqual([{ name: 'Sam Okafor', phonetic: 'oh-KAH-for', role: '', partner: '' }])
    expect(state.answers.music_do_not_play).toEqual([
      { title: 'Shout', artist: 'The Isley Brothers', isrc: null, provider: null, providerTrackId: null, albumArtUrl: null },
    ])
  })

  test('Send to DJ waits for the pending save', async ({ page, seededEvent }) => {
    const { token } = await seedQuestionnaire(seededEvent.eventId)
    await page.goto(`/plan/${token}`)
    const names = question(page, /^Your names/)
    await names.getByRole('button', { name: 'Add person' }).click()
    await names.getByLabel('Name', { exact: true }).fill('Ana')
    await question(page, 'Anything else we should know?').getByRole('textbox').fill('No line dances')
    // Sent straight after the edit, well inside the debounce.
    await page.getByRole('button', { name: 'Send to DJ' }).click()
    await expect(page.getByText('Sent to your DJ')).toBeVisible()
    const state = await questionnaireState(seededEvent.eventId)
    expect(state.submitted_at).not.toBeNull()
    expect(state.answers.music_other).toBe('No line dances')
    expect(state.answers.about_names).toEqual([{ name: 'Ana', phonetic: '', role: '', partner: '' }])
  })

  test('a save lost to the network is retried once automatically', async ({ page, seededEvent }) => {
    const { token } = await seedQuestionnaire(seededEvent.eventId)
    let failed = false
    await page.route('**/api/plan/*', (route) => {
      if (route.request().method() === 'PUT' && !failed) {
        failed = true
        return route.abort()
      }
      return route.continue()
    })
    await page.goto(`/plan/${token}`)
    await question(page, 'Anything else we should know?').getByRole('textbox').fill('Retry me')
    await expect(page.getByText("Couldn't save. Check your connection.")).toBeVisible()
    await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 10_000 })
    expect((await questionnaireState(seededEvent.eventId)).answers).toEqual({ music_other: 'Retry me' })
  })

  test('a refused save drops the value and shows the error', async ({ page, seededEvent }) => {
    const { token } = await seedQuestionnaire(seededEvent.eventId)
    await page.route('**/api/plan/*', (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({ status: 400, json: { status: 'invalid' } })
        : route.continue()
    )
    await page.goto(`/plan/${token}`)
    const field = question(page, 'Anything else we should know?').getByRole('textbox')
    await field.fill('Refused')
    await expect(page.getByText("Couldn't save. Check your connection.")).toBeVisible()
    await expect(field).toHaveValue('')
    // Settled: hiding the tab doesn't re-send it.
    let puts = 0
    page.on('request', (r) => {
      if (r.url().includes('/api/plan/') && r.method() === 'PUT') puts++
    })
    await setVisibility(page, 'hidden')
    await page.waitForTimeout(300)
    expect(puts).toBe(0)
  })

  test('typing before hydration is not lost: the form waits for the app', async ({ page, seededEvent }) => {
    const { token } = await seedQuestionnaire(seededEvent.eventId)
    // Slow scripts, as on a weak phone connection.
    await page.route('**/_next/static/**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000))
      await route.continue()
    })
    await page.goto(`/plan/${token}`, { waitUntil: 'commit' })
    const field = question(page, 'Anything else we should know?').getByRole('textbox')
    await expect(field).toBeDisabled()
    const saved = page.waitForResponse(isSave, { timeout: 15_000 })
    await field.fill('Early bird')
    expect((await saved).ok()).toBe(true)
    expect((await questionnaireState(seededEvent.eventId)).answers).toEqual({ music_other: 'Early bird' })
  })

  test('a second tab shows the edit once it becomes visible', async ({ context, page, seededEvent }) => {
    const { token } = await seedQuestionnaire(seededEvent.eventId)
    await page.goto(`/plan/${token}`)
    const other = await context.newPage()
    await other.goto(`/plan/${token}`)

    const saved = page.waitForResponse(isSave)
    await question(page, 'How should we introduce you?').getByRole('textbox').fill('Mr. and Mrs. Okafor')
    expect((await saved).ok()).toBe(true)

    const intro = question(other, 'How should we introduce you?').getByRole('textbox')
    await expect(intro).toHaveValue('')
    await setVisibility(other, 'hidden')
    await setVisibility(other, 'visible')
    await expect(intro).toHaveValue('Mr. and Mrs. Okafor')
  })

  test('the DJ locking makes it read-only; regenerating kills the old link', async ({ browser, page, seededEvent }) => {
    const { token } = await seedQuestionnaire(seededEvent.eventId)
    await page.goto(`/plan/${token}`)

    const djContext = await browser.newContext()
    try {
      const dj = await djContext.newPage()
      await loginAsDj(dj, seededEvent.djEmail)
      await dj.goto(`/dj/${seededEvent.eventId}/planning/questionnaire`)
      const q = dj.getByRole('region', { name: 'Questionnaire' })
      await q.getByRole('button', { name: 'Lock questionnaire' }).click()
      await expect(q.getByRole('button', { name: 'Unlock questionnaire' })).toBeVisible()

      // The couple's next edit hits the lock.
      const anything = () => question(page, 'Anything else we should know?').getByRole('textbox')
      await anything().fill('Play it loud')
      await expect(page.getByText(LOCKED, { exact: true })).toBeVisible()
      await expect(anything()).toBeDisabled()
      await expect(page.getByRole('button', { name: 'Send to DJ' })).toHaveCount(0)
      // The rejected edit is dropped: the form shows what the server has.
      await expect(anything()).toHaveValue('')
      expect((await questionnaireState(seededEvent.eventId)).answers).toEqual({})

      // Nothing is pending, so hiding doesn't re-send the rejected edit.
      let puts = 0
      page.on('request', (r) => {
        if (r.url().includes('/api/plan/') && r.method() === 'PUT') puts++
      })
      await setVisibility(page, 'hidden')
      await page.waitForTimeout(300)
      expect(puts).toBe(0)

      await page.reload()
      await expect(page.getByText(LOCKED, { exact: true })).toBeVisible()
      await expect(anything()).toBeDisabled()

      // A DJ unlock shows up when the couple comes back to the tab.
      await q.getByRole('button', { name: 'Unlock questionnaire' }).click()
      await expect(q.getByRole('button', { name: 'Lock questionnaire', exact: true })).toBeVisible()
      await setVisibility(page, 'hidden')
      await setVisibility(page, 'visible')
      await expect(anything()).toBeEnabled()
      await expect(page.getByText(LOCKED, { exact: true })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Send to DJ' })).toBeVisible()

      await q.getByRole('button', { name: 'Regenerate link' }).click()
      await q.getByRole('button', { name: 'Regenerate', exact: true }).click()
      await expect(q.getByTestId('plan-url')).toContainText('/plan/')
      await page.reload()
      await expect(page.getByText(INACTIVE, { exact: true })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Plan your music' })).toHaveCount(0)
    } finally {
      await djContext.close()
    }
  })

  test('hostile input: invalid, oversize, malformed and dead tokens; noindex and no-referrer', async ({ page, seededEvent }) => {
    const { token } = await seedQuestionnaire(seededEvent.eventId)
    const api = `/api/plan/${token}`

    const load = await page.request.get(api)
    expect(load.status()).toBe(200)
    expect(load.headers()['cache-control']).toBe('no-store')
    expect(Object.keys(await load.json()).sort()).toEqual(
      ['answers', 'djFooter', 'eventDate', 'eventName', 'intro', 'locked', 'questions', 'status', 'submitted', 'title'].sort()
    )

    const bad = await page.request.put(api, { data: { about_names: 'not a list' } })
    expect(bad.status()).toBe(400)
    expect(await bad.json()).toEqual({ status: 'invalid' })
    const notJson = await page.request.put(api, { data: '{nope', headers: { 'content-type': 'application/json' } })
    expect(notJson.status()).toBe(400)
    const huge = await page.request.put(api, {
      data: JSON.stringify({ music_other: 'x'.repeat(130 * 1024) }),
      headers: { 'content-type': 'application/json' },
    })
    expect(huge.status()).toBe(413)
    expect(await huge.json()).toEqual({ status: 'invalid' })

    // Under the body cap, every answer within its own limits, but over 64 KB once parsed.
    const person = { name: '€'.repeat(120), phonetic: '€'.repeat(120), role: '€'.repeat(80), partner: '€'.repeat(120) }
    const crowd = Array.from({ length: 30 }, () => person)
    const heavyBody = JSON.stringify({ entrance_people: crowd, toasts_people: crowd })
    expect(Buffer.byteLength(heavyBody)).toBeGreaterThan(65536)
    expect(Buffer.byteLength(heavyBody)).toBeLessThan(128 * 1024)
    const heavy = await page.request.put(api, { data: heavyBody, headers: { 'content-type': 'application/json' } })
    expect(heavy.status()).toBe(400)
    expect(await heavy.json()).toEqual({ status: 'invalid' })

    // Only parsed answers are stored: unknown keys never reach the row.
    const ok = await page.request.put(api, { data: { music_other: 'hello', injected: { a: 1 } } })
    expect(await ok.json()).toEqual({ status: 'ok' })
    expect((await questionnaireState(seededEvent.eventId)).answers).toEqual({ music_other: 'hello' })

    // Malformed and unknown tokens look the same.
    const unknown = 'A'.repeat(43)
    for (const path of ['/api/plan/not-a-token', `/api/plan/${unknown}`]) {
      const r = await page.request.get(path)
      expect(r.status()).toBe(404)
      expect(await r.json()).toEqual({ status: 'inactive' })
      expect(await (await page.request.put(path, { data: {} })).json()).toEqual({ status: 'inactive' })
      expect(await (await page.request.post(`${path}/submit`)).json()).toEqual({ status: 'inactive' })
    }
    for (const t of ['not-a-token', unknown]) {
      await page.goto(`/plan/${t}`)
      await expect(page.getByText(INACTIVE, { exact: true })).toBeVisible()
    }

    const html = await (await page.request.get(`/plan/${token}`)).text()
    expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/)
    await page.goto(`/plan/${token}`)
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer')
  })
})


// ---- DJ review and apply ----

const song = (title: string, artist: string) => ({
  title,
  artist,
  isrc: null,
  provider: null,
  providerTrackId: null,
  albumArtUrl: null,
})
const SHOUT = song('Shout', 'The Isley Brothers')
const NAMES = [{ name: 'Sam Okafor', phonetic: 'oh-KAH-for', role: '', partner: '' }]
const isApply = (r: { url(): string; request(): { method(): string } }) =>
  r.url().endsWith('/questionnaire/apply') && r.request().method() === 'POST'

test('DJ apply: review, apply all, removals spare DJ songs, unplaceable stays pending, cross-DJ 404', async ({
  page,
  browser,
  seededEvent,
}) => {
  const eventId = seededEvent.eventId
  await seedQuestionnaire(eventId)
  const first = await seedRunOfShowItem(eventId, 'First dance', { position: 0, momentKey: 'first_dance' })
  // The DJ already has Shout on Must play; the couple's matching pick must neither duplicate nor delete it.
  await seedEventSong(eventId, 'must_play', 'Shout', 'The Isley Brothers')
  await setQuestionnaireAnswers(eventId, {
    about_names: NAMES,
    first_dance_song: { song: PERFECT, note: '' },
    music_must_play: [SHOUT],
    music_do_not_play: [SHOUT],
  })

  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${eventId}/planning`)
  const panel = page.getByRole('region', { name: 'Changes from the couple' })
  await expect(page.getByTestId('planning-dot')).toBeVisible()
  await expect(panel).toContainText('Sets the song on First dance')
  await expect(panel).toContainText('Adds 1 song to Do not play')

  const applied = page.waitForResponse(isApply)
  await panel.getByRole('button', { name: 'Apply all' }).click()
  const body = await (await applied).json()
  expect(body.failed).toEqual([])
  expect(body.unplaceable).toEqual([])
  await expect(panel).toHaveCount(0)
  await expect(page.getByTestId('planning-dot')).toHaveCount(0)
  await expect(page.getByText('Perfect').first()).toBeVisible()
  await page.getByRole('navigation', { name: 'Planning' }).getByRole('link', { name: 'Songs' }).click()
  const dnp = page.getByRole('region', { name: 'Do not play', exact: true })
  await expect(dnp.getByText('Shout')).toBeVisible()
  await expect(dnp.getByText('Couple', { exact: true })).toBeVisible()
  expect((await eventSongRows(eventId)).sort((a, b) => a.list.localeCompare(b.list))).toEqual([
    { list: 'do_not_play', title: 'Shout', source: 'client' },
    { list: 'must_play', title: 'Shout', source: 'dj' },
  ])
  await page.goto(`/dj/${eventId}/run-of-show/print`)
  await expect(page.getByText(/Couple: .*Sam Okafor/)).toBeVisible()

  // The couple removes Shout from both lists: only the couple's own row goes.
  await setQuestionnaireAnswers(eventId, {
    about_names: NAMES,
    first_dance_song: { song: PERFECT, note: '' },
    music_must_play: [],
    music_do_not_play: [],
  })
  await page.goto(`/dj/${eventId}/planning`)
  await expect(panel).toContainText('Removes 1 song from Do not play')
  const removed = page.waitForResponse(isApply)
  await panel.getByRole('button', { name: 'Apply all' }).click()
  expect((await removed).ok()).toBe(true)
  await expect(panel).toHaveCount(0)
  expect(await eventSongRows(eventId)).toEqual([{ list: 'must_play', title: 'Shout', source: 'dj' }])

  // Unknown ids are refused; a cross-DJ POST is a 404.
  const url = `/api/dj/${eventId}/questionnaire/apply`
  expect((await page.request.post(url, { data: { changes: [{ questionId: 'nope', fingerprint: 'x' }] } })).status()).toBe(400)
  expect((await page.request.post(url, { data: { changes: [] } })).status()).toBe(400)
  const other = await seedEvent({ tableCount: 1 })
  const ctx = await browser.newContext()
  try {
    const page2 = await ctx.newPage()
    await loginAsDj(page2, other.djEmail)
    expect((await page2.request.post(url, { data: { changes: [{ questionId: 'first_dance_song', fingerprint: 'x' }] } })).status()).toBe(404)
  } finally {
    await ctx.close()
    await teardownEvent(other)
  }

  // No First dance moment: the change can't be placed and stays pending.
  expect((await page.request.delete(`/api/dj/${eventId}/run-of-show/${first.id}`)).ok()).toBe(true)
  expect(await runOfShowRows(eventId)).toHaveLength(0)
  await setQuestionnaireAnswers(eventId, {
    about_names: NAMES,
    first_dance_song: { song: song('Thinking Out Loud', 'Ed Sheeran'), note: '' },
  })
  await page.goto(`/dj/${eventId}/planning`)
  await expect(panel).toContainText("Can't place: no First dance moment in the run of show")
  await expect(panel.getByRole('button', { name: 'Apply First dance song' })).toHaveCount(0)
  const thinking = { song: song('Thinking Out Loud', 'Ed Sheeran'), note: '' }
  // A stale fingerprint (the DJ reviewed a different answer) is not applied.
  const stale = await page.request.post(url, {
    data: { changes: [{ questionId: 'first_dance_song', fingerprint: fingerprintAnswer({ song: PERFECT, note: '' } as never) }] },
  })
  expect((await stale.json()).changed).toEqual(['first_dance_song'])
  const direct = await page.request.post(url, {
    data: { changes: [{ questionId: 'first_dance_song', fingerprint: fingerprintAnswer(thinking as never) }] },
  })
  expect((await direct.json()).unplaceable).toEqual(['first_dance_song'])
  await page.reload()
  await expect(panel).toContainText("Can't place")
  await expect(page.getByTestId('planning-dot')).toBeVisible()
})
