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

// A filter on a table that no longer exists (deleted while active) falls back to all.
export function resolveTableFilter(filter: TableFilter, tableIds: Set<string>): TableFilter {
  return filter === ALL_GUESTS || filter === UNASSIGNED || tableIds.has(filter) ? filter : ALL_GUESTS
}

/** What the table filter narrows to, for copy. */
export type FilterScope = { kind: 'all' } | { kind: 'unassigned' } | { kind: 'table'; label: string }

export function filterScope(filter: TableFilter, tableLabels: Map<string, string>): FilterScope {
  if (filter === UNASSIGNED) return { kind: 'unassigned' }
  const label = filter === ALL_GUESTS ? undefined : tableLabels.get(filter)
  return label === undefined ? { kind: 'all' } : { kind: 'table', label }
}

function scopeNoun(scope: FilterScope): string {
  return scope.kind === 'unassigned' ? 'unassigned guest' : 'guest'
}

function scopeWhere(scope: FilterScope): string {
  return scope.kind === 'table' ? ` at ${tableDisplayName(scope.label)}` : ''
}

// S17: the count under the heading describes the table filter AND the search together.
// Null when nothing narrows the list (the heading already counts everyone).
export function filterSummary(shown: number, scope: FilterScope, q: string): string | null {
  const query = q.trim()
  if (scope.kind === 'all' && !query) return null
  const matching = query ? ` matching "${query}"` : ''
  return `Showing ${plural(shown, scopeNoun(scope))}${scopeWhere(scope)}${matching}`
}

// S17: the empty state names the same combination ("No guests at Table 4 match "ana"").
export function emptyGuestsMessage(total: number, scope: FilterScope, q: string): string {
  const query = q.trim()
  if (query) return `No ${scopeNoun(scope)}s${scopeWhere(scope)} match "${query}"`
  if (scope.kind === 'unassigned' && total > 0) return 'Everyone has a table.'
  if (scope.kind === 'table' && total > 0) return `Nobody is seated at ${tableDisplayName(scope.label)} yet.`
  return 'No guests yet. Add the first one above.'
}
