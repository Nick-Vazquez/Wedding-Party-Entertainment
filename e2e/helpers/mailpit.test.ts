import { test, expect } from '@playwright/test'
import { extractMagicLink, waitForMagicLink } from './mailpit'

test('extracts the magic link URL from a raw email body', () => {
  const body =
    'Hi,\n\nLog in here: https://app.example.test/auth/v1/verify?token=pkce_abc123&type=magiclink&redirect_to=https://app.example.test\n\nThanks'
  expect(extractMagicLink(body)).toBe(
    'https://app.example.test/auth/v1/verify?token=pkce_abc123&type=magiclink&redirect_to=https://app.example.test'
  )
})

test('throws when no magic link is present', () => {
  expect(() => extractMagicLink('no link in this body')).toThrow('no magic link found in email body')
})

test('waitForMagicLink times out when no mail arrives', async () => {
  await expect(
    waitForMagicLink({ baseUrl: 'http://127.0.0.1:1', email: 'nobody@example.test', timeoutMs: 200, intervalMs: 50 })
  ).rejects.toThrow('timed out waiting for magic link email to nobody@example.test')
})
