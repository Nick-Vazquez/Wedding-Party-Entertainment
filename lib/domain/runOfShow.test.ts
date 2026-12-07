import { describe, expect, it } from 'vitest'
import { formatPlannedMinutes, parsePlannedTime, parseRunOfShowRows } from './runOfShow'

const row = (over: Record<string, unknown> = {}) => ({
  id: 'a',
  position: 0,
  title: 'First dance',
  moment_key: null,
  planned_minutes: 1090,
  duration_minutes: 4,
  pinned: false,
  song: null,
  song_note: null,
  people: [],
  script: null,
  cue: null,
  vendors: [],
  vendor_notes: null,
  dj_notes: null,
  updated_at: '2026-12-06T00:00:00Z',
  ...over,
})

describe('parseRunOfShowRows', () => {
  it('maps columns and sorts by position', () => {
    const out = parseRunOfShowRows([row({ id: 'b', position: 2 }), row({ id: 'a', position: 1 })])
    expect(out.map((i) => i.id)).toEqual(['a', 'b'])
    expect(out[0]).toMatchObject({ plannedMinutes: 1090, durationMinutes: 4, momentKey: null })
  })

  it('keeps the row and drops an invalid vendor', () => {
    const [item] = parseRunOfShowRows([row({ vendors: ['photo', 'dj'] })])
    expect(item.vendors).toEqual(['photo'])
  })

  it('drops a person without a name and defaults the rest', () => {
    const [item] = parseRunOfShowRows([row({ people: [{ name: 'Ana' }, { phonetic: 'x' }, 'junk'] })])
    expect(item.people).toEqual([{ name: 'Ana', phonetic: '', role: '', partner: '' }])
  })

  it('turns a garbage song into null', () => {
    expect(parseRunOfShowRows([row({ song: { nope: 1 } })])[0].song).toBeNull()
    expect(parseRunOfShowRows([row({ song: 'x' })])[0].song).toBeNull()
  })

  it('drops rows that are not rows', () => {
    expect(parseRunOfShowRows([null, 'x', row({ title: '' })])).toEqual([])
  })
})

describe('formatPlannedMinutes', () => {
  it.each([
    [0, '12:00 AM'],
    [1090, '6:10 PM'],
    [1450, '12:10 AM'],
    [720, '12:00 PM'],
    [null, 'TBD'],
  ])('%s -> %s', (m, s) => expect(formatPlannedMinutes(m)).toBe(s))
})

describe('parsePlannedTime', () => {
  it('rolls past midnight when more than 12h earlier than after', () => {
    expect(parsePlannedTime('00:10', 1430)).toBe(1450)
  })
  it('does not roll for small or no reference', () => {
    expect(parsePlannedTime('17:00', 1090)).toBe(1020)
    expect(parsePlannedTime('00:10', null)).toBe(10)
  })
  it('rejects malformed input', () => {
    for (const bad of ['', 'x', '24:00', '12:60', '1230', '12:5', '-1:00'])
      expect(parsePlannedTime(bad, null)).toBeNull()
    expect(parsePlannedTime('9:05', null)).toBe(545)
  })
})
