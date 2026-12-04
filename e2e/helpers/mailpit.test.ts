import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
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

// Mailpit only filters on /api/v1/search; /api/v1/messages ignores `query` and
// returns every recipient's mail, newest first.
test('waitForMagicLink returns the link sent to that address, not the newest one', async () => {
  const server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://mailpit')
    res.setHeader('content-type', 'application/json')
    if (url.pathname.startsWith('/api/v1/message/')) {
      const id = url.pathname.split('/').pop()
      return res.end(JSON.stringify({ Text: `http://auth.test/auth/v1/verify?token=${id}` }))
    }
    const filtered = url.pathname === '/api/v1/search' && url.searchParams.get('query') === 'to:mine@example.test'
    res.end(JSON.stringify({ messages: filtered ? [{ ID: 'mine' }] : [{ ID: 'theirs' }, { ID: 'mine' }] }))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo

  try {
    const link = await waitForMagicLink({ baseUrl: `http://127.0.0.1:${port}`, email: 'mine@example.test' })
    expect(link).toBe('http://auth.test/auth/v1/verify?token=mine')
  } finally {
    server.close()
  }
})
