import { createHash, randomBytes } from 'node:crypto'

// Couple questionnaire links. Only the sha256 hex of the token is stored; never log the token.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

function sha256Hex(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

export function generatePlanToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: sha256Hex(token) }
}

// null for anything that can't be a generated token, so junk never reaches the database.
export function hashPlanToken(token: string): string | null {
  return TOKEN_PATTERN.test(token) ? sha256Hex(token) : null
}
