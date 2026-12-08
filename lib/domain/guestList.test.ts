import { describe, expect, it } from 'vitest'
import {
  filterByTable,
  filterGuests,
  guestCountsByTable,
  guestsHeading,
  tableDisplayName,
  unassignConsequence,
  unassignedCount,
} from './guestList'

const tableLabels = new Map([
  ['t1', 'Table 1'],
  ['th', 'Head table'],
])
const guests = [
  { id: 'a', name: 'Ana Álvarez', tableId: 't1' },
  { id: 'b', name: 'Ben Brooks', tableId: null },
  { id: 'j', name: 'José Ortiz', tableId: 'th' },
  { id: 'k', name: 'Kim Lee', tableId: 'th' },
]
const ids = (list: { id: string }[]) => list.map((g) => g.id)

describe('filterGuests', () => {
  it('returns everything for an empty or blank query', () => {
    expect(filterGuests(guests, tableLabels, '')).toBe(guests)
    expect(filterGuests(guests, tableLabels, '   ')).toBe(guests)
  })

  it('matches a substring of the name, ignoring case', () => {
    expect(ids(filterGuests(guests, tableLabels, 'BROOK'))).toEqual(['b'])
  })

  it('matches the table label', () => {
    expect(ids(filterGuests(guests, tableLabels, 'head'))).toEqual(['j', 'k'])
  })

  it('ignores accents in both directions', () => {
    expect(ids(filterGuests(guests, tableLabels, 'jose'))).toEqual(['j'])
    expect(ids(filterGuests(guests, tableLabels, 'álv'))).toEqual(['a'])
    expect(ids(filterGuests(guests, tableLabels, 'alvarez'))).toEqual(['a'])
  })

  it('does not match an unassigned guest on a table label', () => {
    expect(ids(filterGuests(guests, tableLabels, 'table'))).toEqual(['a', 'j', 'k'])
  })

  it('returns nothing when nothing matches', () => {
    expect(filterGuests(guests, tableLabels, 'zed')).toEqual([])
  })
})

describe('filterByTable', () => {
  it('filters to all, unassigned or one table', () => {
    expect(ids(filterByTable(guests, 'all'))).toEqual(['a', 'b', 'j', 'k'])
    expect(ids(filterByTable(guests, 'unassigned'))).toEqual(['b'])
    expect(ids(filterByTable(guests, 'th'))).toEqual(['j', 'k'])
  })
})

describe('guest counts', () => {
  it('counts guests per table and leaves empty tables out', () => {
    const counts = guestCountsByTable(guests)
    expect(counts.get('t1')).toBe(1)
    expect(counts.get('th')).toBe(2)
    expect(counts.get('t9')).toBeUndefined()
  })

  it('counts unassigned guests, including ones pointing at an unknown table', () => {
    expect(unassignedCount(guests, new Set(['t1', 'th']))).toBe(1)
    expect(unassignedCount(guests, new Set(['t1']))).toBe(3)
  })
})

describe('copy', () => {
  it('summarises the list in the heading', () => {
    expect(guestsHeading(142, 9)).toBe('Guests (142 · 9 unassigned)')
    expect(guestsHeading(3, 0)).toBe('Guests (3)')
  })

  it('names bare-number tables as tables', () => {
    expect(tableDisplayName('4')).toBe('Table 4')
    expect(tableDisplayName('Table 4')).toBe('Table 4')
    expect(tableDisplayName('Head table')).toBe('Head table')
  })

  it('states the unassign count, and says so at zero', () => {
    expect(unassignConsequence(8)).toBe('8 guests will be unassigned.')
    expect(unassignConsequence(1)).toBe('1 guest will be unassigned.')
    expect(unassignConsequence(0)).toBe('No guests are seated here.')
  })
})
