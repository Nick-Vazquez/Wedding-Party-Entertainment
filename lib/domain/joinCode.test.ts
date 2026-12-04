import { describe, it, expect } from 'vitest'
import { generateJoinCode, joinCodeStatus, normalizeJoinCode, validateJoinCode } from './joinCode'

describe('generateJoinCode', () => {
  it('returns a 6-character uppercase code', () => {
    const code = generateJoinCode(() => 0.5)
    expect(code).toHaveLength(6)
    expect(code).toMatch(/^[A-Z2-9]+$/)
  })

  it('excludes ambiguous characters 0 O 1 I', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateJoinCode(() => i / 50)
      expect(code).not.toMatch(/[0O1I]/)
    }
  })

  it('is deterministic for a given rng', () => {
    const rng = () => 0.1
    expect(generateJoinCode(rng)).toBe(generateJoinCode(rng))
  })
})

describe('normalizeJoinCode', () => {
  it('trims and upper-cases', () => {
    expect(normalizeJoinCode('  sarahTom26 ')).toBe('SARAHTOM26')
  })
})

describe('validateJoinCode', () => {
  it('accepts 4 to 12 letters and digits', () => {
    for (const code of ['ABCD', 'SARAHTOM26', 'ABCDEFGH1234', '0O1I', 'CLASS26']) {
      expect(validateJoinCode(code), code).toBeNull()
    }
  })

  it('rejects other lengths and characters', () => {
    for (const code of ['', 'ABC', 'ABCDEFGH12345', 'SARAH TOM', 'SARAH-TOM', 'ZOË26', 'abcd']) {
      expect(validateJoinCode(code), code).toBe('invalid')
    }
  })

  it('blocks reserved words exactly and profanity anywhere', () => {
    for (const code of ['ADMIN', 'EVENT', 'DISPLAY', 'FUCK', 'BIGSHIT26']) {
      expect(validateJoinCode(code), code).toBe('blocked')
    }
    expect(validateJoinCode('EVENT26')).toBeNull()
  })
})

describe('joinCodeStatus', () => {
  const event = { eventId: 'e1', currentCode: 'SARAHTOM26', codes: ['ABC234', 'SARAHTOM26'] }
  const status = (code: string, ownerId: string | null = null, codes = event.codes) =>
    joinCodeStatus(code, { ...event, codes, ownerId })

  it("recognises the event's own codes", () => {
    expect(status('SARAHTOM26', 'e1')).toBe('current')
    expect(status('ABC234', 'e1')).toBe('own')
  })

  it('reports a new code as available, taken, invalid or blocked', () => {
    expect(status('NEWCODE')).toBe('available')
    expect(status('NEWCODE', 'e2')).toBe('taken')
    expect(status('NO')).toBe('invalid')
    expect(status('ADMIN')).toBe('blocked')
  })

  it('allows only old codes once the event has five', () => {
    const full = ['ABC234', 'SARAHTOM26', 'CODE3', 'CODE4', 'CODE5']
    expect(status('NEWCODE', null, full)).toBe('limit')
    expect(status('ABC234', 'e1', full)).toBe('own')
  })
})
