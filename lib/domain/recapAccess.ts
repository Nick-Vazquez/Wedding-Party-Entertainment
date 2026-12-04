import { randomBytes, randomInt } from 'node:crypto'

// No look-alikes (0/o, 1/l/i); lowercase so it is easy to type on a phone.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
export const MIN_PASSWORD_LENGTH = 4
export const MAX_PASSWORD_LENGTH = 64

export function generateRecapSlug(): string {
  return randomBytes(16).toString('base64url')
}

export function generateRecapPassword(): string {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  return `${group()}-${group()}`
}

export function parseRecapPassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const password = raw.trim()
  return password.length >= MIN_PASSWORD_LENGTH && password.length <= MAX_PASSWORD_LENGTH ? password : null
}
