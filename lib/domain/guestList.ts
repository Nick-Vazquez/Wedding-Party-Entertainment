// Pure helpers for the DJ Guests pane (doc 02): search, counts and copy.

export type GuestRow = { id: string; name: string; tableId: string | null }

// Lowercase and strip diacritics, so "José" and "jose" compare equal.
export function foldForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

// D3: case- and accent-insensitive substring match on the guest name and on the
// table label. Plain substring, not fuzzy: the order never shifts while typing.
export function filterGuests<G extends GuestRow>(guests: G[], tableLabels: Map<string, string>, q: string): G[] {
  const needle = foldForSearch(q.trim())
  if (!needle) return guests
  return guests.filter((g) => {
    if (foldForSearch(g.name).includes(needle)) return true
    const label = g.tableId ? tableLabels.get(g.tableId) : undefined
    return label !== undefined && foldForSearch(label).includes(needle)
  })
}

/** 'all', 'unassigned', or a table id. */
export type TableFilter = string

export const ALL_GUESTS = 'all'
export const UNASSIGNED = 'unassigned'

export function filterByTable<G extends GuestRow>(guests: G[], filter: TableFilter): G[] {
  if (filter === ALL_GUESTS) return guests
  if (filter === UNASSIGNED) return guests.filter((g) => g.tableId === null)
  return guests.filter((g) => g.tableId === filter)
}

// Guests per table id. Tables with nobody seated are absent; read with `?? 0`.
export function guestCountsByTable(guests: GuestRow[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const g of guests) {
    if (g.tableId) counts.set(g.tableId, (counts.get(g.tableId) ?? 0) + 1)
  }
  return counts
}

// A guest whose table id isn't a known table counts as unassigned, like the finder does.
export function unassignedCount(guests: GuestRow[], tableIds: Set<string>): number {
  return guests.filter((g) => !g.tableId || !tableIds.has(g.tableId)).length
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

// "Guests (142 · 9 unassigned)"; the unassigned part only when there are any.
export function guestsHeading(total: number, unassigned: number): string {
  return unassigned > 0 ? `Guests (${total} · ${unassigned} unassigned)` : `Guests (${total})`
}

// A bare number reads as a table ("Delete Table 4?"); other labels stand alone ("Delete Head table?").
export function tableDisplayName(label: string): string {
  return /^\d+$/.test(label.trim()) ? `Table ${label.trim()}` : label
}

// S14: the delete-table consequence for seated guests, never boilerplate at zero.
export function unassignConsequence(seated: number): string {
  if (seated === 0) return 'No guests are seated here.'
  return `${plural(seated, 'guest')} will be unassigned.`
}
