// Public origin for absolute URLs in link previews. Not derived from request headers,
// which are spoofable and differ behind proxies.
export function getSiteOrigin(): URL {
  const configured = process.env.SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL
  if (!configured) return new URL(`http://localhost:${process.env.PORT || 3000}`)
  return new URL(configured.includes('://') ? configured : `https://${configured}`)
}
