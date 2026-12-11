import { test, expect, type Page } from '@playwright/test'
import { waitForMagicLink, waitForSignInCode } from './helpers/mailpit'
import { E2E_DJ_PASSWORD, seedEvent, teardownEvent } from './helpers/seed'

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'

function freshEmail() {
  return `dj-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`
}

async function requestCode(page: Page, email: string) {
  await page.goto('/dj/login')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Email me a code' }).click()
  // Wait for the code step (the server action has returned) before polling mailpit,
  // or the one-time-token row may not be committed yet and verify fails as otp_expired.
  await expect(page.getByLabel('Sign-in code')).toBeVisible()
}

test('DJ signs up and logs in with an emailed code', async ({ page }) => {
  const email = freshEmail()
  await requestCode(page, email)

  await page.getByLabel('Sign-in code').fill(await waitForSignInCode({ baseUrl: MAILPIT_URL, email }))
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dj$/)
  await expect(page.getByRole('heading', { name: 'Your events' })).toBeVisible()
})

test('the same email also carries a working magic link', async ({ page }) => {
  const email = freshEmail()
  await requestCode(page, email)

  await page.goto(await waitForMagicLink({ baseUrl: MAILPIT_URL, email }))
  await expect(page).toHaveURL(/\/dj$/)
  await expect(page.getByRole('heading', { name: 'Your events' })).toBeVisible()
})

test('a wrong code shows an error and keeps the code step', async ({ page }) => {
  await requestCode(page, freshEmail())

  await page.getByLabel('Sign-in code').fill('000000')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('That code is wrong or has expired.')).toBeVisible()
  await expect(page.getByLabel('Sign-in code')).toBeVisible()
})

test('DJ logs in with a password, and a wrong one gets a generic error', async ({ page }) => {
  const seeded = await seedEvent({ tableCount: 0 })
  try {
    await page.goto('/dj/login')
    await page.getByLabel('Email').fill(seeded.djEmail)
    await page.getByLabel('Password').fill('not-the-password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByText('That email and password don’t match.')).toBeVisible()

    await page.getByLabel('Email').fill(seeded.djEmail)
    await page.getByLabel('Password').fill(E2E_DJ_PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/dj$/)
    await expect(page.getByRole('heading', { name: 'Your events' })).toBeVisible()
  } finally {
    await teardownEvent(seeded)
  }
})

test('DJ sets a password on the account page and signs in with it', async ({ page }) => {
  const seeded = await seedEvent({ tableCount: 0 })
  const newPassword = 'a-brand-new-password'
  try {
    await page.goto('/dj/login')
    await page.getByLabel('Email').fill(seeded.djEmail)
    await page.getByLabel('Password').fill(E2E_DJ_PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/dj$/)

    await page.goto('/dj/account')
    await page.getByLabel('New password').fill(newPassword)
    await page.getByLabel('Confirm password').fill(newPassword)
    await page.getByRole('button', { name: 'Save password' }).click()
    await expect(page.getByText('Password saved.')).toBeVisible()

    await page.context().clearCookies()
    await page.goto('/dj/login')
    await page.getByLabel('Email').fill(seeded.djEmail)
    await page.getByLabel('Password').fill(newPassword)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/dj$/)
  } finally {
    await teardownEvent(seeded)
  }
})
