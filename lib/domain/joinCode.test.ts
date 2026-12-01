import { describe, it, expect } from 'vitest'
import { generateJoinCode } from './joinCode'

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
