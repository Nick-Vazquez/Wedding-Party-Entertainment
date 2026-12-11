import { test, expect } from '@playwright/test'
import { waitForMagicLink } from './helpers/mailpit'
import { approveEmail, removeWaitlistEmail } from './helpers/seed'

const freshEmail = () => `dj-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`

test('DJ logs in via magic link', async ({ page }) => {
  const email = freshEmail()
  // The sign-in gate only lets approved waitlist emails create an account.
  await approveEmail(email)

  try {
    await page.goto('/dj/login')
    await page.getByPlaceholder('you@example.com').fill(email)
    await page.getByRole('button', { name: 'Send magic link' }).click()
    // The server action's fetch is still in flight when click() resolves (it's a
    // progressively-enhanced form submit, not a full navigation) — without this,
    // mailpit can be polled and the magic link visited before Supabase has
    // committed the one-time-token row, producing an intermittent otp_expired.
    await page.waitForLoadState('networkidle')

    const magicLink = await waitForMagicLink({
      baseUrl: process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324',
      email,
    })

    await page.goto(magicLink)
    await expect(page).toHaveURL(/\/dj$/)
    await expect(page.getByRole('heading', { name: 'Your events' })).toBeVisible()
  } finally {
    await removeWaitlistEmail(email)
  }
})

test('unapproved email gets a friendly rejection and a waitlist link', async ({ page }) => {
  await page.goto('/dj/login')
  await page.getByPlaceholder('you@example.com').fill(freshEmail())
  await page.getByRole('button', { name: 'Send magic link' }).click()

  await expect(page.getByRole('alert')).toContainText("That email isn't approved yet.")
  await expect(page.getByRole('link', { name: /join the waitlist/i })).toHaveAttribute('href', /\/#waitlist$/)
})
