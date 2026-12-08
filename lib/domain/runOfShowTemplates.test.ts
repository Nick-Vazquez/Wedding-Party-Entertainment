import { describe, expect, it } from 'vitest'
import { parseTemplates } from './planningTemplates'
import type { RunOfShowItem } from './runOfShow'
import {
  INSERTABLE_MOMENTS,
  STANDARD_WEDDING,
  itemsFromTemplate,
  runOfShowTemplateBodySchema,
  templateFromItems,
} from './runOfShowTemplates'

describe('STANDARD_WEDDING', () => {
  it('has the standard moments in order', () => {
    expect(
      STANDARD_WEDDING.body.items.map((i) => [i.momentKey, i.durationMinutes, i.vendors, i.pinned])
    ).toEqual([
      ['cocktail_hour', 60, ['catering'], false],
      ['grand_entrance', 10, ['photo', 'video', 'coordinator'], false],
      ['welcome', 5, [], false],
      ['first_dance', 5, ['photo', 'video'], false],
      ['dinner', 75, ['catering'], true],
      ['toasts', 20, ['photo', 'video'], false],
      ['parent_dance_1', 5, ['photo', 'video'], false],
      ['parent_dance_2', 5, ['photo', 'video'], false],
      ['cake_cutting', 10, ['photo', 'catering'], false],
      ['open_dancing', 90, [], false],
      ['bouquet_garter', 10, ['photo'], false],
      ['last_dance', 5, ['photo', 'video'], false],
      ['send_off', 15, ['photo', 'video', 'coordinator'], false],
    ])
    expect(STANDARD_WEDDING).toMatchObject({ id: null, kind: 'run_of_show', builtIn: true })
  })

  it('has unique moment keys', () => {
    const keys = STANDARD_WEDDING.body.items.map((i) => i.momentKey)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('itemsFromTemplate', () => {
  it('chains times from the start', () => {
    const items = itemsFromTemplate(STANDARD_WEDDING.body, 1080)
    expect(items[0].plannedMinutes).toBe(1080)
    expect(items[1]).toMatchObject({ momentKey: 'grand_entrance', plannedMinutes: 1140, position: 1 })
    expect(items.map((i) => i.position)).toEqual(items.map((_, i) => i))
  })
  it('leaves everything TBD without a start', () => {
    expect(itemsFromTemplate(STANDARD_WEDDING.body, null).every((i) => i.plannedMinutes === null)).toBe(true)
  })
  it('counts null durations as 0 and clamps to 2879', () => {
    const body = {
      items: [
        { title: 'A', momentKey: null, durationMinutes: null, pinned: false, vendors: [] },
        { title: 'B', momentKey: null, durationMinutes: 3000, pinned: false, vendors: [] },
        { title: 'C', momentKey: null, durationMinutes: 5, pinned: false, vendors: [] },
      ],
    }
    expect(itemsFromTemplate(body, 100).map((i) => i.plannedMinutes)).toEqual([100, 100, 2879])
  })
  it('leaves content fields empty', () => {
    expect(itemsFromTemplate(STANDARD_WEDDING.body, 0)[0]).toMatchObject({
      song: null, songNote: null, people: [], script: null, cue: null, vendorNotes: null, djNotes: null,
    })
  })
})

describe('templateFromItems', () => {
  it('keeps only structure, in position order', () => {
    const base = {
      id: 'x', plannedMinutes: 600, song: { title: 's' }, songNote: 'n', people: [{ name: 'a' }],
      script: 's', cue: 'c', vendorNotes: 'v', djNotes: 'd', updatedAt: '',
    }
    const items = [
      { ...base, position: 1, title: 'Two', momentKey: null, durationMinutes: 5, pinned: true, vendors: ['photo'] },
      { ...base, position: 0, title: 'One', momentKey: 'dinner', durationMinutes: null, pinned: false, vendors: [] },
    ] as unknown as RunOfShowItem[]
    expect(templateFromItems(items)).toEqual({
      items: [
        { title: 'One', momentKey: 'dinner', durationMinutes: null, pinned: false, vendors: [] },
        { title: 'Two', momentKey: null, durationMinutes: 5, pinned: true, vendors: ['photo'] },
      ],
    })
  })
})

describe('INSERTABLE_MOMENTS', () => {
  it('has the expected keys', () => {
    expect(INSERTABLE_MOMENTS.map((m) => m.momentKey)).toEqual([
      'processional', 'recessional', 'hora', 'money_dance', 'anniversary_dance', 'sparkler_exit',
    ])
    expect(INSERTABLE_MOMENTS.some((m) => m.pinned)).toBe(false)
  })
})

describe('runOfShowTemplateBodySchema', () => {
  it('never throws and drops invalid items', () => {
    const r = runOfShowTemplateBodySchema.parse({
      items: [
        { title: '  Ok  ', momentKey: 'a', durationMinutes: 5.5, vendors: ['photo', 'bogus'], pinned: 'x' },
        { title: '' },
        null,
        { title: 'Dup', momentKey: 'a', durationMinutes: 3 },
        { title: 'Neg', durationMinutes: -1 },
      ],
    })
    expect(r.items).toEqual([
      { title: 'Ok', momentKey: 'a', durationMinutes: null, pinned: false, vendors: ['photo'] },
      { title: 'Neg', momentKey: null, durationMinutes: null, pinned: false, vendors: [] },
    ])
    expect(runOfShowTemplateBodySchema.parse('junk')).toEqual({ items: [] })
  })
  it('works with parseTemplates', () => {
    const out = parseTemplates(
      [{ id: '1', kind: 'run_of_show', name: 'T', body: { items: [{ title: 'A' }] } }],
      'run_of_show',
      runOfShowTemplateBodySchema
    )
    expect(out).toHaveLength(1)
  })
})

describe('runOfShowTemplateBodySchema momentKey', () => {
  it('nulls keys that would fail the database check', () => {
    const body = runOfShowTemplateBodySchema.parse({
      items: [
        { title: 'A', momentKey: 'Bad Key!' },
        { title: 'B', momentKey: 'x'.repeat(61) },
        { title: 'C', momentKey: 'ok_key_1' },
      ],
    })
    expect(body.items.map((i) => i.momentKey)).toEqual([null, null, 'ok_key_1'])
  })
})
