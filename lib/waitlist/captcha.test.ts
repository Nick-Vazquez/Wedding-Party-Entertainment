import { describe, it, expect, vi } from 'vitest'
import { checkCaptcha, verifyToken, V3_ACTION } from './captcha'

const keys = { v3Secret: 'v3-secret', v2Secret: 'v2-secret' }

function mockFetch(body: unknown, init: { ok?: boolean } = {}) {
  return vi.fn(
    async (_url: unknown, _init?: unknown) =>
      ({ ok: init.ok ?? true, json: async () => body }) as Response,
  )
}

const run = (
  over: Partial<Parameters<typeof checkCaptcha>[0]>,
  fetchImpl: ReturnType<typeof mockFetch>,
) =>
  checkCaptcha({
    v3Token: 't3',
    keys,
    isProduction: true,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    ...over,
  })

const v3ok = (score: number, action = V3_ACTION) => ({ success: true, score, action })

describe('checkCaptcha v3', () => {
  it('admits a high score', async () => {
    expect(await run({}, mockFetch(v3ok(0.9)))).toEqual({
      kind: 'admit',
      captcha: 'v3',
      score: 0.9,
    })
  })

  it('admits at the 0.5 boundary', async () => {
    expect((await run({}, mockFetch(v3ok(0.5)))).kind).toBe('admit')
  })

  it('challenges just below the boundary', async () => {
    expect(await run({}, mockFetch(v3ok(0.49)))).toEqual({ kind: 'challenge' })
  })

  it('challenges on wrong action', async () => {
    expect(await run({}, mockFetch(v3ok(0.9, 'login')))).toEqual({ kind: 'challenge' })
  })

  it('challenges on failed verification', async () => {
    const f = mockFetch({ success: false, 'error-codes': ['timeout-or-duplicate'] })
    expect(await run({}, f)).toEqual({ kind: 'challenge' })
  })

  it('challenges when fetch throws', async () => {
    const f = vi.fn(async () => {
      throw new Error('network')
    })
    expect(await run({}, f as unknown as ReturnType<typeof mockFetch>)).toEqual({
      kind: 'challenge',
    })
  })

  it('challenges when no token is supplied', async () => {
    const f = mockFetch(v3ok(0.9))
    expect(await run({ v3Token: undefined }, f)).toEqual({ kind: 'challenge' })
    expect(f).not.toHaveBeenCalled()
  })
})

describe('checkCaptcha v2', () => {
  it('verifies with the v2 secret only and admits', async () => {
    const f = mockFetch({ success: true })
    const out = await run({ v2Token: 't2' }, f)
    expect(out).toEqual({ kind: 'admit', captcha: 'v2', score: null })
    expect(f).toHaveBeenCalledTimes(1)
    const body = String((f.mock.calls[0][1] as RequestInit).body)
    expect(new URLSearchParams(body).get('secret')).toBe('v2-secret')
    expect(new URLSearchParams(body).get('response')).toBe('t2')
  })

  it('rejects on failure', async () => {
    expect(await run({ v2Token: 't2' }, mockFetch({ success: false }))).toEqual({
      kind: 'reject',
    })
  })
})

describe('checkCaptcha without keys', () => {
  it('skips outside production', async () => {
    const f = mockFetch({})
    expect(await run({ keys: {}, isProduction: false }, f)).toEqual({ kind: 'skipped' })
    expect(f).not.toHaveBeenCalled()
  })

  it('is misconfigured in production', async () => {
    expect(await run({ keys: {}, isProduction: true }, mockFetch({}))).toEqual({
      kind: 'misconfigured',
    })
  })

  it('only skips when the secret for the path taken is absent', async () => {
    const out = await run(
      { v2Token: 't2', keys: { v3Secret: 'x' }, isProduction: false },
      mockFetch({}),
    )
    expect(out).toEqual({ kind: 'skipped' })
  })
})

describe('verifyToken', () => {
  it('maps non-OK, non-JSON and thrown errors to verify-failed', async () => {
    const failed = { success: false, errorCodes: ['verify-failed'] }
    expect(
      await verifyToken('t', 's', mockFetch({}, { ok: false }) as unknown as typeof fetch),
    ).toEqual(failed)
    const badJson = vi.fn(
      async () =>
        ({
          ok: true,
          json: async () => {
            throw new Error('bad')
          },
        }) as unknown as Response,
    )
    expect(await verifyToken('t', 's', badJson as unknown as typeof fetch)).toEqual(failed)
  })
})

describe("verifyToken timeout", () => {
  it("treats a timed-out request as failed and passes a signal", async () => {
    let captured: RequestInit | undefined
    const f = vi.fn(async (_u: unknown, init?: RequestInit) => {
      captured = init
      throw new DOMException("timed out", "TimeoutError")
    })
    const r = await verifyToken("t", "s", f as unknown as typeof fetch)
    expect(r.success).toBe(false)
    expect(captured?.signal).toBeInstanceOf(AbortSignal)
  })
})
