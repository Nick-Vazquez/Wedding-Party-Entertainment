import { expect, type Page } from '@playwright/test'
import { waitForMagicLink } from './mailpit'

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'

export async function loginAsDj(page: Page, email: string): Promise<void> {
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
