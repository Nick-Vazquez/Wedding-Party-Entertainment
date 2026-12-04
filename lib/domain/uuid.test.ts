import { describe, it, expect, vi, afterEach } from 'vitest'
import { isUuid, randomUuid } from './uuid'

afterEach(() => vi.unstubAllGlobals())

describe('uuid', () => {
  it('accepts a UUID and rejects anything else', () => {
    expect(isUuid('3f2b8c1a-9d4e-4f6a-8b2c-1e5d7a9c0b3f')).toBe(true)
    for (const bad of ['', 'abc', 5, null, undefined]) expect(isUuid(bad)).toBe(false)
  })

  it('generates a v4 UUID without crypto.randomUUID', () => {
    const real = globalThis.crypto
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) })
    expect(randomUuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})
