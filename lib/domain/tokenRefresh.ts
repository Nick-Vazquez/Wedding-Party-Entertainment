export function isTokenExpired(expiresAt: string, now: () => number = Date.now): boolean {
  return now() >= Date.parse(expiresAt)
}
