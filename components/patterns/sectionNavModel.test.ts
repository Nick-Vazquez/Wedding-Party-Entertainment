import { describe, expect, it } from 'vitest'
import { activeSectionKey, groupsWithFirst } from './sectionNavModel'

const groups = [
  { label: 'Plan', items: [{ key: 'planning', label: 'Planning', href: '/dj/e/planning' }, { key: 'guests', label: 'Guests', href: '/dj/e/guests' }] },
  { label: 'Event night', items: [{ key: 'live', label: 'Live', href: '/dj/e/live' }] },
  { label: 'Event', items: [{ key: 'details', label: 'Details', href: '/dj/e/details' }] },
]

describe('activeSectionKey', () => {
  it('matches the exact path and sub-paths', () => {
    expect(activeSectionKey(groups, '/dj/e/guests')).toBe('guests')
    expect(activeSectionKey(groups, '/dj/e/guests/sub')).toBe('guests')
  })

  it('needs a segment boundary', () => {
    expect(activeSectionKey(groups, '/dj/e/guestsy')).toBeNull()
  })

  it('prefers the longest href', () => {
    const nested = [{ label: 'G', items: [{ key: 'a', label: 'A', href: '/x' }, { key: 'b', label: 'B', href: '/x/y' }] }]
    expect(activeSectionKey(nested, '/x/y/z')).toBe('b')
    expect(activeSectionKey(nested, '/x/w')).toBe('a')
  })

  it('returns null off every section', () => {
    expect(activeSectionKey(groups, '/dj/e')).toBeNull()
  })
})

describe('groupsWithFirst', () => {
  it('moves the named group first and keeps the rest in order', () => {
    expect(groupsWithFirst(groups, 'Event').map((g) => g.label)).toEqual(['Event', 'Plan', 'Event night'])
    expect(groupsWithFirst(groups, 'Event night').map((g) => g.label)).toEqual(['Event night', 'Plan', 'Event'])
  })

  it('leaves the order alone for an unknown or missing group', () => {
    expect(groupsWithFirst(groups, 'Nope')).toBe(groups)
    expect(groupsWithFirst(groups, undefined)).toBe(groups)
  })
})
