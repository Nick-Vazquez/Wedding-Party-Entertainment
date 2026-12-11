export function extractMagicLink(rawBody: string): string {
  // Supabase's magic-link email links to GoTrue's /auth/v1/verify endpoint
  // (with a one-time token), not directly to our app's /auth/callback.
  // Visiting this link is what triggers the redirect to /auth/callback?code=.
  const regex = /https?:\/\/\S*\/auth\/v1\/verify\?\S+/
  const match = rawBody.match(regex)

  if (!match) {
    throw new Error('no magic link found in email body')
  }

  // Strip trailing punctuation/quotes
  let url = match[0]
  url = url.replace(/['")\]\}]+$/, '')

  return url
}

export function extractSignInCode(rawBody: string): string {
  const match = rawBody.match(/(?<![\d])\d{6}(?![\d])/)
  if (!match) throw new Error('no sign-in code found in email body')
  return match[0]
}

export async function waitForSignInCode(opts: { baseUrl: string; email: string; timeoutMs?: number; intervalMs?: number }): Promise<string> {
  return waitForEmail(opts, extractSignInCode)
}

export async function waitForMagicLink(opts: { baseUrl: string; email: string; timeoutMs?: number; intervalMs?: number }): Promise<string> {
  return retargetToBaseUrl(await waitForEmail(opts, extractMagicLink))
}

async function waitForEmail<T>(opts: {
  baseUrl: string
  email: string
  timeoutMs?: number
  intervalMs?: number
}, extract: (body: string) => T): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 10000
  const intervalMs = opts.intervalMs ?? 500
  const start = Date.now()
  let lastError: unknown

  while (Date.now() - start <= timeoutMs) {
    try {
      // Fetch messages for the given email
      const messagesRes = await fetch(
        `${opts.baseUrl}/api/v1/search?query=to:${encodeURIComponent(opts.email)}`
      )

      if (!messagesRes.ok) {
        // Network/status error - treat as not yet arrived
        await new Promise(resolve => setTimeout(resolve, intervalMs))
        continue
      }

      const messagesData = (await messagesRes.json()) as { messages: Array<{ ID: string }> }

      if (!messagesData.messages || messagesData.messages.length === 0) {
        // No messages yet, retry after interval
        await new Promise(resolve => setTimeout(resolve, intervalMs))
        continue
      }

      // Get the first message's body
      const messageId = messagesData.messages[0].ID
      const messageRes = await fetch(`${opts.baseUrl}/api/v1/message/${messageId}`)

      if (!messageRes.ok) {
        // Network/status error - treat as not yet arrived
        await new Promise(resolve => setTimeout(resolve, intervalMs))
        continue
      }

      const messageData = (await messageRes.json()) as { Text: string }
      return extract(messageData.Text)
    } catch (err) {
      // Network errors (unreachable baseUrl) or no-magic-link-yet - track and retry
      lastError = err
      await new Promise(resolve => setTimeout(resolve, intervalMs))
      continue
    }
  }

  throw new Error(`timed out waiting for sign-in email to ${opts.email}`, { cause: lastError })
}

// GoTrue only redirects to allow-listed URLs (config.jsonc: port 3000), so against a
// server on another port (PLAYWRIGHT_BASE_URL) the verify link lands on the wrong
// origin. Follow it here and hand back our own /auth/callback with the PKCE code;
// the browser still holds the code verifier cookie. A no-op without the env var.
async function retargetToBaseUrl(link: string): Promise<string> {
  const base = process.env.PLAYWRIGHT_BASE_URL
  if (!base) return link
  try {
    const res = await fetch(link, { redirect: 'manual' })
    const location = res.headers.get('location')
    if (!location) return link
    const target = new URL(location)
    if (target.origin === new URL(base).origin) return location
    const code = target.searchParams.get('code')
    return code ? `${base}/auth/callback?code=${encodeURIComponent(code)}` : link
  } catch {
    return link
  }
}
