// Schema for a DJ's public marketing site. Static demo data today; a future site
// builder / dj_profiles row supplies it. Section components take slices of this,
// never fetch on their own.

export type SiteBusiness = {
  name: string
  tagline: string
  logoUrl: string | null
  bookingUrl: string
  instagramHandle: string | null
  serviceArea: string
}

export type GuestFeatureKey = 'tableFinder' | 'trivia' | 'requests' | 'bigScreen' | 'recap'

export type GuestFeature = {
  key: GuestFeatureKey
  moment: string // when in the night, e.g. "Dinner"
  title: string
  body: string
}

export type Step = { title: string; body: string }
export type Testimonial = { quote: string; name: string; event: string }
export type FaqItem = { q: string; a: string }

export type SiteContent = {
  business: SiteBusiness
  hero: { eyebrow: string; headline: string; sub: string; ctaLabel: string }
  guestNight: { heading: string; sub: string; features: GuestFeature[] }
  noApp: { heading: string; body: string }
  beforeTheDay: { heading: string; sub: string; steps: Step[] }
  afterRecap: { heading: string; body: string; bullets: string[] }
  testimonials: Testimonial[]
  faq: FaqItem[]
  closingCta: { heading: string; sub: string; ctaLabel: string }
}
