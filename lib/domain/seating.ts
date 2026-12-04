type TableRef = { id: string }

// A manual pick wins over the DJ's seating. IDs of deleted tables are ignored.
export function effectiveTable<T extends TableRef>(
  tables: T[],
  manualTableId: string | null,
  seatTableId: string | null
): T | null {
  const find = (id: string | null) => tables.find((t) => t.id === id)
  return find(manualTableId) ?? find(seatTableId) ?? null
}

// What to store when a guest picks a table. Choosing their own seat stores
// nothing, which puts the device back to following the DJ's seating.
export function manualPickFor(pickedTableId: string, seatTableId: string | null): string | null {
  return pickedTableId === seatTableId ? null : pickedTableId
}

// A revealed question is still mid-session; pending and finished are not.
export function isTriviaLive(status: string | null | undefined): boolean {
  return status === 'running' || status === 'revealed'
}
