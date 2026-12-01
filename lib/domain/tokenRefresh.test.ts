import { describe, it, expect } from 'vitest'
import { isTokenExpired } from './tokenRefresh'

describe('isTokenExpired', () => {
  it('is false when expiry is in the future', () => {
    expect(isTokenExpired('2026-12-01T00:00:00Z', () => Date.parse('2026-11-30T00:00:00Z'))).toBe(false)
  })

  it('is true when expiry is in the past', () => {
    expect(isTokenExpired('2026-11-30T00:00:00Z', () => Date.parse('2026-12-01T00:00:00Z'))).toBe(true)
  })
})
