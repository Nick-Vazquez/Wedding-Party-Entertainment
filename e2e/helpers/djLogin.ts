import { expect, type Page } from '@playwright/test'
import { E2E_DJ_PASSWORD } from './seed'

// Password sign-in for seeded DJs: no mailpit round trip, so no OTP races between
// parallel specs. e2e/dj-login.spec.ts still covers the code and magic-link paths.
export async function loginAsDj(page: Page, email: string): Promise<void> {
  await page.goto('/dj/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(E2E_DJ_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dj$/)
}
