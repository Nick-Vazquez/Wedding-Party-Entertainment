import { describe, expect, it } from 'vitest'
import { parsePlanning } from './planning'

describe('parsePlanning', () => {
  it('keeps valid fields and nulls a bad hard stop', () => {
    const p = parsePlanning({ hardStop: 'x', venueAndContacts: 'Barn' })
    expect(p.venueAndContacts).toBe('Barn')
    expect(p.hardStop).toBeNull()
  })
  it('defaults on garbage', () => {
    for (const raw of [null, 'x', [], 5]) {
      expect(parsePlanning(raw)).toEqual({
        couple: { people: [], introduction: '' },
        venueAndContacts: '',
        hardStop: null,
      })
    }
  })
  it('drops nameless people and caps at 4', () => {
    const people = [{ name: 'A', phonetic: 'a' }, { phonetic: 'x' }, ...['B', 'C', 'D', 'E'].map((name) => ({ name }))]
    const p = parsePlanning({ couple: { people, introduction: 'hi' } })
    expect(p.couple.people.map((x) => x.name)).toEqual(['A', 'B', 'C', 'D'])
    expect(p.couple.introduction).toBe('hi')
  })
  it('resets over-long text', () => {
    expect(parsePlanning({ venueAndContacts: 'x'.repeat(2001) }).venueAndContacts).toBe('')
  })
})
