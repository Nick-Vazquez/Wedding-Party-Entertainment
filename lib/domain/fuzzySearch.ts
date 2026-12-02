export function buildSearchParams(eventId: string, rawQuery: string) {
  const query = rawQuery.trim()
  if (query.length < 2) return null
  return { eventId, query, threshold: 0.3, limit: 5 }
}
