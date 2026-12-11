import { describe, expect, it } from 'vitest'
import { otpVerifySchema, passwordLoginSchema, setPasswordSchema } from './authForms'

describe('passwordLoginSchema', () => {
  it('normalizes the email', () => {
    expect(passwordLoginSchema.parse({ email: '  DJ@Example.com ', password: 'x' }).email).toBe('dj@example.com')
  })

  it('rejects an empty password', () => {
    expect(passwordLoginSchema.safeParse({ email: 'dj@example.com', password: '' }).success).toBe(false)
  })
})

describe('otpVerifySchema', () => {
  it('accepts a 6-digit code with stray spaces', () => {
    expect(otpVerifySchema.parse({ email: 'dj@example.com', token: ' 123 456 ' }).token).toBe('123456')
  })

  it.each(['12345', '1234567', 'abcdef', ''])('rejects %j', (token) => {
    expect(otpVerifySchema.safeParse({ email: 'dj@example.com', token }).success).toBe(false)
  })
})

describe('setPasswordSchema', () => {
  it('accepts a matching password of 8+ characters', () => {
    expect(setPasswordSchema.safeParse({ password: 'abcdefgh', confirm: 'abcdefgh' }).success).toBe(true)
  })

  it('rejects a short password', () => {
    expect(setPasswordSchema.safeParse({ password: 'abc', confirm: 'abc' }).success).toBe(false)
  })

  it('rejects a mismatched confirmation', () => {
    expect(setPasswordSchema.safeParse({ password: 'abcdefgh', confirm: 'abcdefgX' }).success).toBe(false)
  })

  it('rejects passwords over bcrypt’s 72-byte limit', () => {
    const long = 'a'.repeat(73)
    expect(setPasswordSchema.safeParse({ password: long, confirm: long }).success).toBe(false)
  })
})
