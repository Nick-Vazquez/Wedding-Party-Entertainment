// Sets or removes one query parameter and keeps the rest. Returns the query string
// without a leading '?', or '' when nothing is left.
export function withParam(search: string, key: string, value: string | null): string {
  const params = new URLSearchParams(search)
  if (value === null || value === '') params.delete(key)
  else params.set(key, value)
  return params.toString()
}
