import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { seedDjProfile } from './helpers/seed'
import { waitForMagicLink } from './helpers/mailpit'

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'

async function loginAsDj(page: Page, email: string): Promise<void> {
  await page.goto('/dj/login')
  await page.getByPlaceholder('you@example.com').fill(email)
  await page.getByRole('button', { name: 'Send magic link' }).click()
  await page.waitForLoadState('networkidle')
  await page.goto(await waitForMagicLink({ baseUrl: MAILPIT_URL, email }))
  await expect(page).toHaveURL(/\/dj$/)
}

// The name prompt is modal and hides the rest of the hub from the accessibility tree.
async function openHub(page: Page, joinCode: string) {
  await page.goto(`/event/${joinCode}`)
  const name = page.getByPlaceholder('Type your name')
  if (await name.isVisible().catch(() => false)) {
    await name.fill('Guest')
    await page.getByRole('button', { name: 'Continue' }).click()
  }
}

test('DJ footer links to booking, shows unlinked on displays, and can be hidden', async ({ page, seededEvent }) => {
  const { joinCode, eventId, djEmail } = seededEvent

  await loginAsDj(page, djEmail)
  await page.getByRole('link', { name: 'Business profile' }).click()
  await page.getByLabel('Business name').fill('Night Shift')
  await page.getByLabel('Booking URL').fill('https://nightshift.test/book')
  await page.getByLabel('Instagram handle').fill('@night.shift')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Profile saved.')).toBeVisible()
  await expect(page.getByLabel('Instagram handle')).toHaveValue('night.shift')

  await openHub(page, joinCode)
  const link = page.getByRole('link', { name: 'Music by Night Shift →', includeHidden: true })
  await expect(link).toHaveAttribute('href', 'https://nightshift.test/book')
  await expect(link).toHaveAttribute('target', '_blank')

  for (const path of [`/find/${joinCode}`, `/play/${joinCode}`, `/requests/${joinCode}`]) {
    await page.goto(path)
    await expect(page.locator('footer a'), path).toContainText('Music by Night Shift →')
  }
  for (const path of [`/display/${joinCode}`, `/requests/${joinCode}/display`]) {
    await page.goto(path)
    await expect(page.locator('footer'), path).toHaveText('Music by Night Shift')
    await expect(page.locator('footer a'), path).toHaveCount(0)
  }

  await page.goto(`/dj/${eventId}/settings`)
  const toggle = page.getByLabel('Show DJ footer')
  await expect(toggle).toBeChecked()
  await toggle.uncheck()
  await page.locator('form').filter({ has: toggle }).getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('form').filter({ has: toggle }).getByText('Saved.', { exact: true })).toBeVisible()
  await expect(toggle).not.toBeChecked()

  await page.goto(`/event/${joinCode}`)
  await expect(page.getByRole('link', { name: 'Find your table', includeHidden: true })).toBeAttached()
  await expect(page.getByText('Music by Night Shift')).toHaveCount(0)
})

test('without a booking URL or handle the footer is plain text', async ({ page, seededEvent }) => {
  await seedDjProfile(seededEvent.djUserId, { business_name: 'Night Shift' })
  await page.goto(`/find/${seededEvent.joinCode}`)
  await expect(page.locator('footer')).toHaveText('Music by Night Shift')
  await expect(page.locator('footer a')).toHaveCount(0)
})
