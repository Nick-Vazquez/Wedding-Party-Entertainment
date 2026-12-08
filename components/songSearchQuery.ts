// Doc 01 D4: a typed artist refines the catalog search.
export function songSearchQuery(title: string, artist: string): string {
  const t = title.trim()
  if (!t) return ''
  const a = artist.trim()
  return a ? `${t} ${a}` : t
}
