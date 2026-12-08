import { describe, expect, it } from 'vitest'
import { generateOAuthState, statesMatch } from './oauthState'

describe('generateOAuthState', () => {
  it('is 32 random bytes, base64url', () => {
    expect(generateOAuthState()).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })

  it('differs between calls', () => {
    expect(generateOAuthState()).not.toBe(generateOAuthState())
  })
})

describe('statesMatch', () => {
  it('is true for identical non-empty values', () => {
    expect(statesMatch('abc', 'abc')).toBe(true)
  })

  it('is false for different values, including different lengths', () => {
    expect(statesMatch('abc', 'abd')).toBe(false)
    expect(statesMatch('abc', 'abcd')).toBe(false)
    // same string length, different byte length
    expect(statesMatch('abc', 'abé')).toBe(false)
  })

  it('is false when either side is missing or empty', () => {
    expect(statesMatch(undefined, 'abc')).toBe(false)
    expect(statesMatch('abc', null)).toBe(false)
    expect(statesMatch(undefined, null)).toBe(false)
    expect(statesMatch('', '')).toBe(false)
  })
})
