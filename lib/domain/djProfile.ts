export type DjProfile = {
  businessName: string | null
  logoUrl: string | null
  bookingUrl: string | null
  instagramHandle: string | null
}

export type DjFooter = { name: string; logoUrl: string | null; href: string | null }

// Both parsers: null for blank input, undefined for invalid input.
export function parseBookingUrl(input: string): string | null | undefined {
  const value = input.trim()
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined
  } catch {
    return undefined
  }
}

export function parseInstagramHandle(input: string): string | null | undefined {
  const value = input.trim().replace(/^@/, '')
  if (!value) return null
  // Letters, digits, underscores and single inner periods, up to 30 characters.
  return /^(?!\.)(?!.*\.\.)(?!.*\.$)[A-Za-z0-9._]{1,30}$/.test(value) ? value : undefined
}

// The DJ can write their row without going through the account page, so links are
// re-validated here before they reach an anonymous guest.
export function buildDjFooter(profile: DjProfile | null, show: boolean): DjFooter | null {
  const name = profile?.businessName?.trim()
  if (!show || !profile || !name) return null

  const handle = parseInstagramHandle(profile.instagramHandle ?? '')
  const href =
    parseBookingUrl(profile.bookingUrl ?? '') ?? (handle ? `https://www.instagram.com/${handle}/` : null)

  return { name, logoUrl: profile.logoUrl, href }
}
