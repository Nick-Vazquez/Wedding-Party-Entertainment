import { notesForPrintout, type Planning } from './planning'
import { formatPlannedMinutes, type AnnouncedPerson, type RunOfShowItem, type Vendor } from './runOfShow'

export type PrintView = 'dj' | 'vendor'

export type PrintRow = {
  id: string
  time: string
  title: string
  duration: string | null
  people: string[]
  vendors: Vendor[]
  cue: string | null
  vendorNotes: string | null
  // DJ view only: these keys are absent (not undefined) in the vendor view.
  song?: string
  songNote?: string
  script?: string
  djNotes?: string
}

export type PrintSheet = {
  rows: PrintRow[]
  couple: string[]
  introduction: string
  venue: { name: string; address: string }
  contact: { name: string; phone: string }
  notes: string | null // null unless the DJ opted into notes on printouts
  hardStop: string | null
  lastUpdated: string | null // ISO timestamp
}

function nameWithPhonetic(p: { name: string; phonetic: string }): string {
  return p.phonetic.trim() ? `${p.name} (${p.phonetic.trim()})` : p.name
}

export function formatPerson(p: AnnouncedPerson): string {
  const role = p.role.trim()
  const partner = p.partner.trim()
  return [nameWithPhonetic(p), role, partner && `with ${partner}`].filter(Boolean).join(', ')
}

function newest(stamps: string[]): string | null {
  let best: string | null = null
  let bestMs = -Infinity
  for (const s of stamps) {
    const ms = Date.parse(s)
    if (Number.isFinite(ms) && ms > bestMs) {
      best = s
      bestMs = ms
    }
  }
  return best
}

export function buildPrintSheet(
  items: RunOfShowItem[],
  planning: Planning, view: PrintView,
  planningUpdatedAt: string | null = null
): PrintSheet {
  const rows = items.map((i): PrintRow => {
    const row: PrintRow = {
      id: i.id,
      time: formatPlannedMinutes(i.plannedMinutes),
      title: i.title,
      duration: i.durationMinutes === null ? null : `${i.durationMinutes} min`,
      people: i.people.map(formatPerson),
      vendors: i.vendors,
      cue: i.cue,
      vendorNotes: i.vendorNotes,
    }
    if (view === 'dj') {
      if (i.song) row.song = `${i.song.title} - ${i.song.artist}`
      if (i.songNote) row.songNote = i.songNote
      if (i.script) row.script = i.script
      if (i.djNotes) row.djNotes = i.djNotes
    }
    return row
  })
  return {
    rows,
    couple: planning.couple.people.map(nameWithPhonetic),
    introduction: planning.couple.introduction,
    venue: { name: planning.venueName.trim(), address: planning.venueAddress.trim() },
    contact: { name: planning.contactName.trim(), phone: planning.contactPhone.trim() },
    notes: notesForPrintout(planning),
    hardStop: planning.hardStop === null ? null : formatPlannedMinutes(planning.hardStop),
    lastUpdated: newest([...items.map((i) => i.updatedAt), ...(planningUpdatedAt ? [planningUpdatedAt] : [])]),
  }
}
