import { describe, expect, it } from 'vitest'
import {
  applyTemplateBodySchema,
  itemCreateSchema,
  itemPatchSchema,
  mergePlanning,
  parsePlanningPatch,
  shiftBodySchema,
  toRow,
} from './runOfShowInput'
import { localStartMinutes } from './eventTime'
import { parsePlanning } from './planning'

describe('itemPatchSchema', () => {
  it('accepts a partial body and leaves unsent fields absent', () => {
    const r = itemPatchSchema.parse({ cue: 'on the mic' })
    expect(r).toEqual({ cue: 'on the mic' })
  })

  it('rejects unknown keys, including momentKey', () => {
    expect(itemPatchSchema.safeParse({ momentKey: 'x' }).success).toBe(false)
    expect(itemPatchSchema.safeParse({ bogus: 1 }).success).toBe(false)
  })

  it('enforces limits', () => {
    expect(itemPatchSchema.safeParse({ title: '   ' }).success).toBe(false)
    expect(itemPatchSchema.safeParse({ title: 'x'.repeat(121) }).success).toBe(false)
    expect(itemPatchSchema.safeParse({ cue: 'x'.repeat(201) }).success).toBe(false)
    expect(itemPatchSchema.safeParse({ script: 'x'.repeat(4001) }).success).toBe(false)
    expect(itemPatchSchema.safeParse({ plannedMinutes: 2880 }).success).toBe(false)
    expect(itemPatchSchema.safeParse({ plannedMinutes: 2879 }).success).toBe(true)
    expect(itemPatchSchema.safeParse({ plannedMinutes: null }).success).toBe(true)
    expect(itemPatchSchema.safeParse({ durationMinutes: -1 }).success).toBe(false)
    expect(itemPatchSchema.safeParse({ people: Array(31).fill({ name: 'A' }) }).success).toBe(false)
  })

  it('filters unknown vendors and stores blank text as null', () => {
    const r = itemPatchSchema.parse({ vendors: ['photo', 'dj', 'video'], djNotes: '  ' })
    expect(r.vendors).toEqual(['photo', 'video'])
    expect(r.djNotes).toBeNull()
  })

  it('rejects over-limit person fields instead of blanking them', () => {
    const bad = (k: string, n: number) =>
      itemPatchSchema.safeParse({ people: [{ name: 'A', [k]: 'x'.repeat(n) }] }).success
    expect(bad('phonetic', 121)).toBe(false)
    expect(bad('role', 81)).toBe(false)
    expect(bad('partner', 121)).toBe(false)
    expect(itemPatchSchema.safeParse({ people: [{ name: 'x'.repeat(121) }] }).success).toBe(false)
    expect(bad('phonetic', 120)).toBe(true)
  })

  it('fills person defaults', () => {
    const r = itemPatchSchema.parse({ people: [{ name: ' Ana ' }] })
    expect(r.people).toEqual([{ name: 'Ana', phonetic: '', role: '', partner: '' }])
  })
})

describe('itemCreateSchema', () => {
  it('requires a title and validates momentKey', () => {
    expect(itemCreateSchema.safeParse({}).success).toBe(false)
    expect(itemCreateSchema.safeParse({ title: 'A', momentKey: 'Bad Key' }).success).toBe(false)
    expect(itemCreateSchema.safeParse({ title: 'A', afterPosition: -2 }).success).toBe(false)
    expect(itemCreateSchema.safeParse({ title: 'A', afterPosition: 10001 }).success).toBe(false)
    expect(itemCreateSchema.safeParse({ title: 'A', momentKey: 'hora', afterPosition: -1 }).success).toBe(true)
  })
})

describe('toRow', () => {
  it('maps to snake_case and skips undefined', () => {
    expect(toRow({ plannedMinutes: 60, songNote: undefined, djNotes: null })).toEqual({
      planned_minutes: 60,
      dj_notes: null,
    })
  })
})

describe('body schemas', () => {
  it('bounds shift delta', () => {
    const itemId = '00000000-0000-4000-8000-000000000000'
    expect(shiftBodySchema.safeParse({ itemId, deltaMinutes: 1441 }).success).toBe(false)
    expect(shiftBodySchema.safeParse({ itemId, deltaMinutes: -1440 }).success).toBe(true)
    expect(shiftBodySchema.safeParse({ itemId, deltaMinutes: 1.5 }).success).toBe(false)
  })

  it('accepts standard or a uuid template', () => {
    expect(applyTemplateBodySchema.safeParse({ template: 'standard' }).success).toBe(true)
    expect(applyTemplateBodySchema.safeParse({ template: 'nope' }).success).toBe(false)
  })
})

describe('planning patch and merge', () => {
  it('rejects unknown keys and out-of-range values', () => {
    expect(parsePlanningPatch({ extra: 1 }).ok).toBe(false)
    expect(parsePlanningPatch({ hardStop: 3000 }).ok).toBe(false)
    expect(parsePlanningPatch({ couple: { people: [], introduction: 'x'.repeat(201) } }).ok).toBe(false)
    expect(parsePlanningPatch({ couple: { people: Array(5).fill({ name: 'A', phonetic: '' }), introduction: '' } }).ok).toBe(false)
  })

  it('merges only sent fields onto the current planning', () => {
    const current = parsePlanning({ venueName: 'Hall', hardStop: 1380 })
    const p = parsePlanningPatch({ hardStop: null })
    if (!p.ok) throw new Error('expected ok')
    expect(mergePlanning(current, p.patch)).toEqual({
      couple: { people: [], introduction: '' },
      venueName: 'Hall',
      venueAddress: '',
      contactName: '',
      contactPhone: '',
      notes: '',
      notesOnPrintouts: false,
      hardStop: null,
    })
  })

  it('rejects the legacy key and invalid venue/contact/notes values', () => {
    expect(parsePlanningPatch({ venueAndContacts: 'x' }).ok).toBe(false)
    expect(parsePlanningPatch({ contactPhone: 'call me' }).ok).toBe(false)
    expect(parsePlanningPatch({ notes: 'x'.repeat(4001) }).ok).toBe(false)
    expect(parsePlanningPatch({ notesOnPrintouts: 'true' }).ok).toBe(false)
  })

  it('trims venue/contact text and accepts the notes toggle', () => {
    const p = parsePlanningPatch({ venueName: ' Hall ', contactPhone: ' 555-123-4567 ', notesOnPrintouts: true })
    expect(p).toEqual({ ok: true, patch: { venueName: 'Hall', contactPhone: '555-123-4567', notesOnPrintouts: true } })
  })
})

describe('localStartMinutes', () => {
  it('reads the local wall-clock start', () => {
    expect(localStartMinutes('2026-06-20T22:30:00Z', 'America/New_York')).toBe(18 * 60 + 30)
  })
  it('is null without a start or timezone', () => {
    expect(localStartMinutes(null, null)).toBeNull()
    expect(localStartMinutes('2026-06-20T22:30:00Z', null)).toBeNull()
  })
})
