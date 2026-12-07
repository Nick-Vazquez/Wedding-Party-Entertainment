import { createClient } from '@supabase/supabase-js'
import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { seedEvent, teardownEvent } from './helpers/seed'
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
  await page.goto(`/dj/${seededEvent.eventId}/planning`)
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
  await page.goto(`/dj/${seededEvent.eventId}/planning`)
  const q = page.getByRole('region', { name: 'Questionnaire' })
  await expect(q.getByLabel('Title')).toHaveValue('Plan your music')
  await expect(q.getByRole('list', { name: 'Questions' }).locator(':scope > li')).toHaveCount(18)
})

test('DJ questionnaire: template, edit, reorder, link shown once, regenerate confirm', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/planning`)
  const q = page.getByRole('region', { name: 'Questionnaire' })
  const items = q.getByRole('list', { name: 'Questions' }).locator(':scope > li')

  await q.getByRole('button', { name: 'Standard wedding' }).click()
  await expect(items).toHaveCount(18)
  await expect(q.getByLabel('Title')).toHaveValue('Plan your music')

  // No run of show yet: every moment-bound question warns.
  await expect(items.filter({ hasText: 'Grand entrance song' })).toContainText('No matching moment in the run of show.')
  await expect(q.getByText('No matching moment in the run of show.')).toHaveCount(8)

  // Delete the last-dance question.
  const del = page.waitForResponse((r) => r.url().endsWith('/questionnaire') && r.request().method() === 'PATCH')
  await q.getByRole('button', { name: 'Delete Last dance song' }).click()
  expect((await del).ok()).toBe(true)
  await expect(items).toHaveCount(17)
  await expect(q.getByText('Last dance song')).toHaveCount(0)

  // Add a single choice with two options, then move it up.
  await q.getByLabel('Question type').selectOption('single_choice')
  await q.getByRole('button', { name: 'Add question' }).click()
  await expect(items).toHaveCount(18)
  await expect(q.getByLabel('Option 1', { exact: true })).toHaveValue('Option 1')
  await expect(q.getByLabel('Option 2', { exact: true })).toHaveValue('Option 2')
  await expect(items.last()).toContainText('New question')
  const move = page.waitForResponse((r) => r.url().endsWith('/questionnaire') && r.request().method() === 'PATCH')
  await q.getByRole('button', { name: 'Move New question up' }).click()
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
