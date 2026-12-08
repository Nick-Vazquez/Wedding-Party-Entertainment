import { describe, expect, it } from 'vitest'
import { buildPrintSheet, formatPerson } from './runOfShowPrint'
import type { RunOfShowItem } from './runOfShow'
import type { Planning } from './planning'

const item = (over: Partial<RunOfShowItem> = {}): RunOfShowItem => ({
  id: 'a',
  position: 0,
  title: 'Grand entrance',
  momentKey: null,
  plannedMinutes: 18 * 60,
  durationMinutes: 5,
  pinned: false,
  song: { title: 'Song', artist: 'Artist' } as RunOfShowItem['song'],
  songNote: 'drop at chorus',
  people: [
    { name: 'Priya Raman', phonetic: 'PREE-yuh RAH-mun', role: 'maid of honor', partner: '' },
    { name: 'Sam Lee', phonetic: '', role: '', partner: '' },
  ],
  script: 'SCRIPT',
  cue: 'on my nod',
  vendors: ['photo'],
  vendorNotes: 'wide shot',
  djNotes: 'dj only',
  updatedAt: '2026-12-01T10:00:00Z',
  ...over,
})

const planning: Planning = {
  couple: {
    people: [
      { name: 'Priya Raman', phonetic: 'PREE-yuh RAH-mun' },
      { name: 'Alex', phonetic: '' },
    ],
    introduction: 'Intro',
  },
  venueName: 'The Barn',
  venueAddress: ' 1 Farm Rd ',
  contactName: 'Jo',
  contactPhone: '555-123-4567',
  notes: 'Side door load-in',
  notesOnPrintouts: false,
  hardStop: 23 * 60,
}

describe('buildPrintSheet', () => {
  it('vendor view omits dj-only keys entirely', () => {
    const [row] = buildPrintSheet([item()], planning, 'vendor').rows
    for (const k of ['song', 'songNote', 'script', 'djNotes']) expect(k in row).toBe(false)
    expect(row.vendorNotes).toBe('wide shot')
  })

  it('dj view includes them', () => {
    const [row] = buildPrintSheet([item()], planning, 'dj').rows
    expect(row).toMatchObject({ song: 'Song - Artist', songNote: 'drop at chorus', script: 'SCRIPT', djNotes: 'dj only' })
  })

  it('formats people and couple, dropping missing parts', () => {
    const sheet = buildPrintSheet([item()], planning, 'dj')
    expect(sheet.rows[0].people).toEqual(['Priya Raman (PREE-yuh RAH-mun), maid of honor', 'Sam Lee'])
    expect(sheet.couple).toEqual(['Priya Raman (PREE-yuh RAH-mun)', 'Alex'])
  })

  it('formats time, duration and hard stop; null hard stop stays null', () => {
    const sheet = buildPrintSheet(
      [item({ plannedMinutes: null, durationMinutes: null })],
      { ...planning, hardStop: null },
      'dj'
    )
    expect(sheet.rows[0]).toMatchObject({ time: 'TBD', duration: null })
    expect(sheet.hardStop).toBeNull()
    expect(buildPrintSheet([item()], planning, 'dj').hardStop).toBe('11:00 PM')
  })

  it('carries venue and contact to both views', () => {
    for (const view of ['dj', 'vendor'] as const) {
      const sheet = buildPrintSheet([item()], planning, view)
      expect(sheet.venue).toEqual({ name: 'The Barn', address: '1 Farm Rd' })
      expect(sheet.contact).toEqual({ name: 'Jo', phone: '555-123-4567' })
    }
  })

  it('prints notes only when the toggle is on', () => {
    expect(buildPrintSheet([item()], planning, 'dj').notes).toBeNull()
    for (const view of ['dj', 'vendor'] as const) {
      expect(buildPrintSheet([item()], { ...planning, notesOnPrintouts: true }, view).notes).toBe('Side door load-in')
    }
  })

  it('lastUpdated is the newest updatedAt, null when empty', () => {
    const items = [item({ updatedAt: '2026-12-01T10:00:00Z' }), item({ id: 'b', updatedAt: '2026-12-03T10:00:00Z' })]
    expect(buildPrintSheet(items, planning, 'dj').lastUpdated).toBe('2026-12-03T10:00:00Z')
    expect(buildPrintSheet([], planning, 'dj').lastUpdated).toBeNull()
  })

  it('lastUpdated covers a planning edit newer than every item', () => {
    const items = [item({ updatedAt: '2026-12-01T10:00:00Z' })]
    expect(buildPrintSheet(items, planning, 'dj', '2026-12-05T09:00:00Z').lastUpdated).toBe('2026-12-05T09:00:00Z')
    expect(buildPrintSheet(items, planning, 'dj', '2026-11-01T09:00:00Z').lastUpdated).toBe('2026-12-01T10:00:00Z')
    expect(buildPrintSheet([], planning, 'dj', '2026-12-05T09:00:00Z').lastUpdated).toBe('2026-12-05T09:00:00Z')
  })
})

describe('formatPerson', () => {
  const base = { name: 'Priya Raman', phonetic: 'PREE-yuh RAH-mun', role: 'bride', partner: 'Dev Shah' }
  it('includes phonetic, role and partner', () => {
    expect(formatPerson(base)).toBe('Priya Raman (PREE-yuh RAH-mun), bride, with Dev Shah')
  })
  it('drops missing parts', () => {
    expect(formatPerson({ ...base, phonetic: '', role: '' })).toBe('Priya Raman, with Dev Shah')
    expect(formatPerson({ ...base, partner: '' })).toBe('Priya Raman (PREE-yuh RAH-mun), bride')
    expect(formatPerson({ name: 'Sam', phonetic: '', role: '', partner: '' })).toBe('Sam')
  })
})
