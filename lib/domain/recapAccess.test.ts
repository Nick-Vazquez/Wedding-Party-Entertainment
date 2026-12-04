import { describe, it, expect } from 'vitest'
import { generateRecapPassword, generateRecapSlug, parseRecapPassword } from './recapAccess'

describe('recap access', () => {
  it('generates an unguessable slug and a typeable password', () => {
    expect(generateRecapSlug()).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(generateRecapSlug()).not.toBe(generateRecapSlug())
    expect(generateRecapPassword()).toMatch(/^[a-hj-km-np-z2-9]{4}-[a-hj-km-np-z2-9]{4}$/)
  })

  it('trims and bounds a chosen password', () => {
    expect(parseRecapPassword('  our day ')).toBe('our day')
    expect(parseRecapPassword(' abc ')).toBeNull()
    expect(parseRecapPassword('x'.repeat(65))).toBeNull()
    expect(parseRecapPassword(null)).toBeNull()
  })
})
