import { describe, expect, it } from 'vitest'
import {
  findConflicts,
  formatPlannedMinutes,
  parsePlannedTime,
  parseRunOfShowRows,
  shiftFollowing,
  type RunOfShowItem,
} from './runOfShow'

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

const item = (id: string, position: number, over: Partial<RunOfShowItem> = {}): RunOfShowItem => ({
  ...parseRunOfShowRows([row({ id, position, planned_minutes: null, duration_minutes: null })])[0],
  ...over,
})

describe('shiftFollowing', () => {
  it('shifts later timed unpinned items', () => {
    const items = [
      item('a', 0, { plannedMinutes: 1000 }),
      item('b', 1, { plannedMinutes: 1030 }),
      item('c', 2, { plannedMinutes: 1060 }),
    ]
    expect(shiftFollowing(items, 'a', 15)).toEqual([
      { id: 'b', plannedMinutes: 1045, clamped: false },
      { id: 'c', plannedMinutes: 1075, clamped: false },
    ])
  })
  it('leaves pinned and TBD items unchanged', () => {
    const items = [
      item('a', 0, { plannedMinutes: 1000 }),
      item('b', 1, { plannedMinutes: 1030, pinned: true }),
      item('c', 2, { plannedMinutes: null }),
      item('d', 3, { plannedMinutes: 1060 }),
    ]
    expect(shiftFollowing(items, 'a', 15).map((c) => c.id)).toEqual(['d'])
  })
  it('ignores items before the edited one, with unsorted input', () => {
    const items = [
      item('c', 2, { plannedMinutes: 1060 }),
      item('a', 0, { plannedMinutes: 1000 }),
      item('b', 1, { plannedMinutes: 1030 }),
    ]
    expect(shiftFollowing(items, 'b', 10)).toEqual([{ id: 'c', plannedMinutes: 1070, clamped: false }])
  })
  it('crosses midnight', () => {
    const items = [item('a', 0, { plannedMinutes: 1000 }), item('b', 1, { plannedMinutes: 1430 })]
    expect(shiftFollowing(items, 'a', 30)).toEqual([{ id: 'b', plannedMinutes: 1460, clamped: false }])
  })
  it('clamps at 2879 and 0', () => {
    const hi = [item('a', 0, { plannedMinutes: 1000 }), item('b', 1, { plannedMinutes: 2870 })]
    expect(shiftFollowing(hi, 'a', 30)).toEqual([{ id: 'b', plannedMinutes: 2879, clamped: true }])
    const lo = [item('a', 0, { plannedMinutes: 100 }), item('b', 1, { plannedMinutes: 10 })]
    expect(shiftFollowing(lo, 'a', -30)).toEqual([{ id: 'b', plannedMinutes: 0, clamped: true }])
  })
  it('returns [] for delta 0 or unknown id', () => {
    const items = [item('a', 0, { plannedMinutes: 1000 }), item('b', 1, { plannedMinutes: 1030 })]
    expect(shiftFollowing(items, 'a', 0)).toEqual([])
    expect(shiftFollowing(items, 'zzz', 10)).toEqual([])
  })
  it('reports items already at the clamp boundary as clamped', () => {
    const hi = [item('a', 0, { plannedMinutes: 1000 }), item('b', 1, { plannedMinutes: 2879 })]
    expect(shiftFollowing(hi, 'a', 30)).toEqual([{ id: 'b', plannedMinutes: 2879, clamped: true }])
    const lo = [item('a', 0, { plannedMinutes: 100 }), item('b', 1, { plannedMinutes: 0 })]
    expect(shiftFollowing(lo, 'a', -30)).toEqual([{ id: 'b', plannedMinutes: 0, clamped: true }])
  })
})

describe('findConflicts', () => {
  it('flags out_of_order against the previous timed item, skipping TBD', () => {
    const items = [item('a', 0, { plannedMinutes: 1000 }), item('t', 1), item('b', 2, { plannedMinutes: 990 })]
    expect(findConflicts(items, null)).toEqual([{ itemId: 'b', kind: 'out_of_order' }])
  })
  it('flags overlaps_pinned when an item runs into the next pinned item', () => {
    const items = [
      item('a', 0, { plannedMinutes: 1080, durationMinutes: 30 }),
      item('p', 1, { plannedMinutes: 1100, pinned: true }),
    ]
    expect(findConflicts(items, null)).toEqual([{ itemId: 'a', kind: 'overlaps_pinned' }])
  })
  it('does not flag overlap when it ends exactly at the pinned time', () => {
    const items = [
      item('a', 0, { plannedMinutes: 1080, durationMinutes: 20 }),
      item('p', 1, { plannedMinutes: 1100, pinned: true }),
    ]
    expect(findConflicts(items, null)).toEqual([])
  })
  it('flags past_hard_stop using start plus duration', () => {
    const items = [item('a', 0, { plannedMinutes: 1400, durationMinutes: 45 })]
    expect(findConflicts(items, 1440)).toEqual([{ itemId: 'a', kind: 'past_hard_stop' }])
    expect(findConflicts(items, 1445)).toEqual([])
    expect(findConflicts(items, null)).toEqual([])
  })
  it('sorts by position before checking', () => {
    const items = [item('b', 1, { plannedMinutes: 990 }), item('a', 0, { plannedMinutes: 1000 })]
    expect(findConflicts(items, null)).toEqual([{ itemId: 'b', kind: 'out_of_order' }])
  })
  it('ignores TBD items for every kind', () => {
    const items = [item('a', 0, { durationMinutes: 999 }), item('p', 1, { plannedMinutes: 10, pinned: true })]
    expect(findConflicts(items, 5)).toEqual([{ itemId: 'p', kind: 'past_hard_stop' }])
  })
})
