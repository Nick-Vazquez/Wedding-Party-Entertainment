const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I

export const MIN_CODE_LENGTH = 4
export const MAX_CODE_LENGTH = 12
export const MAX_CODES_PER_EVENT = 5 // also enforced by migration 0044

// Route names and words that read as official: blocked only as the whole code.
const RESERVED = new Set([
  'ADMIN', 'AUTH', 'DASHBOARD', 'DISPLAY', 'EVENT', 'FIND', 'HELP', 'LOGIN', 'NULL', 'PLAY',
  'REQUESTS', 'SETTINGS', 'SIGNIN', 'SIGNUP', 'SUPPORT', 'UNDEFINED',
  'ARSE', 'CRAP', 'DICK', 'PISS', 'TWAT', 'WANK',
])
// Blocked anywhere in the code. Kept to words that rarely occur inside innocent ones.
const PROFANITY = ['BITCH', 'CUNT', 'FAGGOT', 'FUCK', 'NIGGA', 'NIGGER', 'PENIS', 'SHIT', 'VAGINA', 'WHORE']

export type JoinCodeStatus = 'available' | 'own' | 'current' | 'taken' | 'invalid' | 'blocked' | 'limit'

export function normalizeJoinCode(input: string): string {
  return input.trim().toUpperCase()
}

// For a DJ-chosen code, already normalised. Generated codes are not checked.
export function validateJoinCode(code: string): 'invalid' | 'blocked' | null {
  if (!new RegExp(`^[A-Z0-9]{${MIN_CODE_LENGTH},${MAX_CODE_LENGTH}}$`).test(code)) return 'invalid'
  return RESERVED.has(code) || PROFANITY.some((word) => code.includes(word)) ? 'blocked' : null
}

// ownerId: the event that holds the code now or held it before, if any.
export function joinCodeStatus(
  code: string,
  event: { eventId: string; currentCode: string; codes: string[]; ownerId: string | null }
): JoinCodeStatus {
  if (code === event.currentCode) return 'current'
  // Going back to an old code is always allowed.
  if (event.codes.includes(code)) return 'own'
  const problem = validateJoinCode(code)
  if (problem) return problem
  if (event.codes.length >= MAX_CODES_PER_EVENT) return 'limit'
  return event.ownerId && event.ownerId !== event.eventId ? 'taken' : 'available'
}

export function generateJoinCode(rng: () => number = Math.random): string {
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += ALPHABET[Math.floor(rng() * ALPHABET.length) % ALPHABET.length]
  }
  return code
}
