import { test, expect } from './helpers/fixtures'
import { loginAsDj } from './helpers/djLogin'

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
