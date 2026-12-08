import { describe, expect, it } from 'vitest'
import { isValidPhone, notesForPrintout, parsePlanning } from './planning'

const EMPTY = {
  couple: { people: [], introduction: '' },
  venueName: '',
  venueAddress: '',
  contactName: '',
  contactPhone: '',
  notes: '',
  notesOnPrintouts: false,
  hardStop: null,
}

describe('parsePlanning', () => {
  it('keeps valid fields and nulls a bad hard stop', () => {
    const p = parsePlanning({ hardStop: 'x', venueName: 'Barn', contactPhone: '555-123-4567', notesOnPrintouts: true })
    expect(p.venueName).toBe('Barn')
    expect(p.contactPhone).toBe('555-123-4567')
    expect(p.notesOnPrintouts).toBe(true)
    expect(p.hardStop).toBeNull()
  })
  it('defaults on garbage', () => {
    for (const raw of [null, 'x', [], 5]) expect(parsePlanning(raw)).toEqual(EMPTY)
  })
  it('drops nameless people and caps at 4', () => {
    const people = [{ name: 'A', phonetic: 'a' }, { phonetic: 'x' }, ...['B', 'C', 'D', 'E'].map((name) => ({ name }))]
    const p = parsePlanning({ couple: { people, introduction: 'hi' } })
    expect(p.couple.people.map((x) => x.name)).toEqual(['A', 'B', 'C', 'D'])
    expect(p.couple.introduction).toBe('hi')
  })
  it('resets over-long or invalid stored values', () => {
    const p = parsePlanning({ venueName: 'x'.repeat(201), notes: 'x'.repeat(4001), contactPhone: 'call me', notesOnPrintouts: 'yes' })
    expect(p).toEqual(EMPTY)
  })

  describe('legacy venueAndContacts', () => {
    it('moves the blob to notes and keeps it on printouts', () => {
      const p = parsePlanning({ venueAndContacts: 'Barn\nJo 555-1234' })
      expect(p).toEqual({ ...EMPTY, notes: 'Barn\nJo 555-1234', notesOnPrintouts: true })
      expect('venueAndContacts' in p).toBe(false)
    })
    it('never overwrites existing notes or the toggle', () => {
      const p = parsePlanning({ venueAndContacts: 'old', notes: 'new', notesOnPrintouts: false })
      expect(p).toMatchObject({ notes: 'new', notesOnPrintouts: false })
    })
    it('ignores a blank blob', () => {
      expect(parsePlanning({ venueAndContacts: '  ' })).toEqual(EMPTY)
    })
  })
})

describe('isValidPhone', () => {
  it.each(['', '5551234', '555-123-4567', '(555) 123-4567', '+44 20 7946 0958', '555.123.4567 x12', '555 123 4567 ext. 9'])(
    'accepts %j',
    (s) => expect(isValidPhone(s)).toBe(true)
  )
  it.each(['call me', '555-12', '12 x 34567', '555-123-4567 ext', '++5551234567', '5'.repeat(41)])('rejects %j', (s) =>
    expect(isValidPhone(s)).toBe(false)
  )
})

describe('notesForPrintout', () => {
  it('returns trimmed notes only when the toggle is on', () => {
    expect(notesForPrintout({ notes: ' Load in via side door \n', notesOnPrintouts: true })).toBe('Load in via side door')
    expect(notesForPrintout({ notes: 'Load in via side door', notesOnPrintouts: false })).toBeNull()
  })
  it('is null for blank notes even when on', () => {
    expect(notesForPrintout({ notes: '  \n ', notesOnPrintouts: true })).toBeNull()
  })
})
