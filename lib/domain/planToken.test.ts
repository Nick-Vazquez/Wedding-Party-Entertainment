import { describe, expect, it } from 'vitest'
import { generatePlanToken, hashPlanToken } from './planToken'

describe('plan tokens', () => {
  it('generates a 43-char base64url token with a 64-char hex hash', () => {
    const { token, hash } = generatePlanToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('hashes a token to its generated hash', () => {
    const { token, hash } = generatePlanToken()
    expect(hashPlanToken(token)).toBe(hash)
  })

  it('generates distinct tokens', () => {
    expect(generatePlanToken().token).not.toBe(generatePlanToken().token)
  })

  it('rejects malformed tokens', () => {
    expect(hashPlanToken('abc')).toBeNull()
    expect(hashPlanToken('a'.repeat(42) + '/')).toBeNull()
    expect(hashPlanToken('a'.repeat(44))).toBeNull()
  })
})
