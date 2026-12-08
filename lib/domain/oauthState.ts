import { randomBytes, timingSafeEqual } from 'node:crypto'

export function generateOAuthState(): string {
  return randomBytes(32).toString('base64url')
}

export function statesMatch(cookie: string | undefined, param: string | null): boolean {
  if (!cookie || !param) return false
  const a = Buffer.from(cookie)
  const b = Buffer.from(param)
  // timingSafeEqual throws on unequal lengths.
  return a.length === b.length && timingSafeEqual(a, b)
}
