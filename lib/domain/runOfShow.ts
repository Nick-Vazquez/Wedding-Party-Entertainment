import { z } from 'zod'
import { parseSongRef, type SongRef } from './songRef'

export const VENDORS = ['photo', 'video', 'catering', 'venue', 'coordinator', 'officiant'] as const
export type Vendor = (typeof VENDORS)[number]

export type AnnouncedPerson = { name: string; phonetic: string; role: string; partner: string }

export type RunOfShowItem = {
  id: string
  position: number
  title: string
  momentKey: string | null
  plannedMinutes: number | null
  durationMinutes: number | null
  pinned: boolean
  song: SongRef | null
  songNote: string | null
  people: AnnouncedPerson[]
  script: string | null
  cue: string | null
  vendors: Vendor[]
  vendorNotes: string | null
  djNotes: string | null
  updatedAt: string
}

export const MAX_PEOPLE = 30

export const personSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phonetic: z.string().max(120).catch(''),
  role: z.string().max(80).catch(''),
  partner: z.string().max(120).catch(''),
})

const text = (max: number) => z.string().max(max).nullable().catch(null)

const rowSchema = z.object({
  id: z.string(),
  position: z.number().int(),
  title: z.string().min(1).max(120),
  moment_key: z.string().nullable().catch(null),
  planned_minutes: z.number().int().min(0).max(2879).nullable().catch(null),
  duration_minutes: z.number().int().min(0).nullable().catch(null),
  pinned: z.boolean().catch(false),
  song: z.unknown(),
  song_note: text(200),
  people: z.unknown(),
  script: text(4000),
  cue: text(200),
  vendors: z.unknown(),
  vendor_notes: text(2000),
  dj_notes: text(2000),
  updated_at: z.string().catch(''),
})

function parsePeople(raw: unknown): AnnouncedPerson[] {
  if (!Array.isArray(raw)) return []
  return raw
    .flatMap((p) => {
      const r = personSchema.safeParse(p)
      return r.success ? [r.data] : []
    })
    .slice(0, MAX_PEOPLE)
}

function parseVendors(raw: unknown): Vendor[] {
  if (!Array.isArray(raw)) return []
  const out: Vendor[] = []
  for (const v of raw) {
    if ((VENDORS as readonly unknown[]).includes(v) && !out.includes(v as Vendor)) out.push(v as Vendor)
  }
  return out
}

// Invalid rows are dropped, not fatal. Output is ordered by position.
export function parseRunOfShowRows(rows: unknown[]): RunOfShowItem[] {
  const out: RunOfShowItem[] = []
  for (const raw of rows) {
    const r = rowSchema.safeParse(raw)
    if (!r.success) continue
    const d = r.data
    out.push({
      id: d.id,
      position: d.position,
      title: d.title,
      momentKey: d.moment_key,
      plannedMinutes: d.planned_minutes,
      durationMinutes: d.duration_minutes,
      pinned: d.pinned,
      song: d.song == null ? null : parseSongRef(d.song),
      songNote: d.song_note,
      people: parsePeople(d.people),
      script: d.script,
      cue: d.cue,
      vendors: parseVendors(d.vendors),
      vendorNotes: d.vendor_notes,
      djNotes: d.dj_notes,
      updatedAt: d.updated_at,
    })
  }
  return out.sort((a, b) => a.position - b.position)
}

export function formatPlannedMinutes(m: number | null): string {
  if (m === null) return 'TBD'
  const day = ((m % 1440) + 1440) % 1440
  const h24 = Math.floor(day / 60)
  const min = day % 60
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${String(min).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`
}

// "HH:MM" -> minutes after midnight. A time more than 12h earlier than `after`
// is read as past midnight (+1440). Malformed input returns null.
export function parsePlannedTime(input: string, after: number | null): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(input.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  const base = h * 60 + min
  return after !== null && after - base > 720 ? base + 1440 : base
}

const MAX_PLANNED = 2879

const byPosition = (items: RunOfShowItem[]) => [...items].sort((a, b) => a.position - b.position)

// Shifts timed, unpinned items after `itemId` (by position) by deltaMinutes.
// Returns changed items only; `clamped` marks values forced into 0-2879.
export function shiftFollowing(
  items: RunOfShowItem[],
  itemId: string,
  deltaMinutes: number,
): { id: string; plannedMinutes: number; clamped: boolean }[] {
  if (deltaMinutes === 0) return []
  const sorted = byPosition(items)
  const idx = sorted.findIndex((i) => i.id === itemId)
  if (idx === -1) return []
  const out: { id: string; plannedMinutes: number; clamped: boolean }[] = []
  for (const item of sorted.slice(idx + 1)) {
    if (item.pinned || item.plannedMinutes === null) continue
    const raw = item.plannedMinutes + deltaMinutes
    const plannedMinutes = Math.min(MAX_PLANNED, Math.max(0, raw))
    if (plannedMinutes === item.plannedMinutes && plannedMinutes === raw) continue
    out.push({ id: item.id, plannedMinutes, clamped: plannedMinutes !== raw })
  }
  return out
}

// out_of_range is UI-only (set from clamped shifts); findConflicts never emits it.
export type Conflict = {
  itemId: string
  kind: 'out_of_order' | 'overlaps_pinned' | 'past_hard_stop' | 'out_of_range'
}

export function findConflicts(items: RunOfShowItem[], hardStop: number | null): Conflict[] {
  const sorted = byPosition(items)
  const conflicts: Conflict[] = []
  let prevTimed: number | null = null
  sorted.forEach((item, i) => {
    const start = item.plannedMinutes
    if (start === null) return
    const end = start + (item.durationMinutes ?? 0)
    if (prevTimed !== null && start < prevTimed) conflicts.push({ itemId: item.id, kind: 'out_of_order' })
    prevTimed = start
    if (!item.pinned) {
      const nextPinned = sorted.slice(i + 1).find((n) => n.pinned && n.plannedMinutes !== null)
      if (nextPinned && end > nextPinned.plannedMinutes!) {
        conflicts.push({ itemId: item.id, kind: 'overlaps_pinned' })
      }
    }
    if (hardStop !== null && end > hardStop) conflicts.push({ itemId: item.id, kind: 'past_hard_stop' })
  })
  return conflicts
}
