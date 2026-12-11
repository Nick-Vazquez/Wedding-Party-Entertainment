export const V3_ACTION = 'waitlist'
export const V3_MIN_SCORE = 0.5

const SITEVERIFY_URL = 'https://www.google.com/recaptcha/api/siteverify'

export type SiteverifyResult = {
  success: boolean
  score?: number
  action?: string
  hostname?: string
  errorCodes: string[]
}

export async function verifyToken(
  token: string,
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SiteverifyResult> {
  const failed: SiteverifyResult = { success: false, errorCodes: ['verify-failed'] }
  try {
    const res = await fetchImpl(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }).toString(),
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return failed
    const json = (await res.json()) as Record<string, unknown>
    if (!json || typeof json !== 'object') return failed
    return {
      success: json.success === true,
      score: typeof json.score === 'number' ? json.score : undefined,
      action: typeof json.action === 'string' ? json.action : undefined,
      hostname: typeof json.hostname === 'string' ? json.hostname : undefined,
      errorCodes: Array.isArray(json['error-codes']) ? (json['error-codes'] as string[]) : [],
    }
  } catch {
    return failed
  }
}

export type CaptchaKeys = { v3Secret?: string; v2Secret?: string }

export type CaptchaOutcome =
  | { kind: 'admit'; captcha: 'v2' | 'v3'; score: number | null }
  | { kind: 'skipped' }
  | { kind: 'challenge' }
  | { kind: 'reject' }
  | { kind: 'misconfigured' }

export async function checkCaptcha(input: {
  v3Token?: string
  v2Token?: string
  keys: CaptchaKeys
  isProduction: boolean
  fetchImpl?: typeof fetch
}): Promise<CaptchaOutcome> {
  const { v3Token, v2Token, keys, isProduction, fetchImpl } = input

  // A v2 token means the user is answering a challenge; otherwise v3 path.
  const secret = v2Token ? keys.v2Secret : keys.v3Secret
  if (!secret) return isProduction ? { kind: 'misconfigured' } : { kind: 'skipped' }

  if (v2Token) {
    const r = await verifyToken(v2Token, secret, fetchImpl)
    return r.success ? { kind: 'admit', captcha: 'v2', score: null } : { kind: 'reject' }
  }

  if (!v3Token) return { kind: 'challenge' }
  const r = await verifyToken(v3Token, secret, fetchImpl)
  if (!r.success || r.action !== V3_ACTION || r.score === undefined || r.score < V3_MIN_SCORE) {
    return { kind: 'challenge' }
  }
  return { kind: 'admit', captcha: 'v3', score: r.score }
}
