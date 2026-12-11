import type { SiteContent } from './siteContent'

export const demoSite: SiteContent = {
  business: {
    name: 'Golden Hour Sound',
    tagline: 'Wedding & event DJ',
    logoUrl: null,
    bookingUrl: 'https://example.com/book',
    instagramHandle: 'goldenhoursound',
    serviceArea: 'Austin & the Hill Country',
  },
  hero: {
    eyebrow: 'Wedding & event DJ · Austin',
    headline: "Your guests won't just dance. They'll play, request, and remember.",
    sub: 'Great music, plus an interactive night your guests join from their phones. No app, no sign-up.',
    ctaLabel: 'Check your date',
  },
  guestNight: {
    heading: 'The night, through your guests’ eyes',
    sub: 'Every guest scans the QR code on their table. Here’s what happens next.',
    features: [
      { key: 'tableFinder', moment: 'Arrival', title: 'Find your table', body: 'Guests type their name (typos are fine) and see their seat on your floor plan. No more crowding the seating chart.' },
      { key: 'trivia', moment: 'Dinner', title: 'Live trivia about you two', body: 'Tables team up to answer questions about your story. Majority vote picks the answer, then a reveal and a live leaderboard.' },
      { key: 'requests', moment: 'Dance floor', title: 'Song requests, curated', body: 'Guests search, request and upvote songs. Your DJ approves in one tap, so the floor stays full and your do-not-play list stays respected.' },
      { key: 'bigScreen', moment: 'All night', title: 'The big screen', body: 'A projector or TV shows trivia, the leaderboard and what’s coming up, in sync with every phone in the room.' },
      { key: 'recap', moment: 'The morning after', title: 'Your night, recapped', body: 'A private recap page with the night’s highlights, and a personal “Your night” card for every guest.' },
    ],
  },
  noApp: {
    heading: 'Scan. That’s it.',
    body: 'No app to download, no account to make. Grandma can do it, and the groomsmen will do it twice.',
  },
  beforeTheDay: {
    heading: 'Before the big day',
    sub: 'Planning happens in one place, not a 40-message email thread.',
    steps: [
      { title: 'Check your date', body: 'Tell us when and where. We’ll confirm availability within a day.' },
      { title: 'Planning questionnaire', body: 'Must-plays, do-not-plays, first dance, entrances and your trivia questions, all in one simple form.' },
      { title: 'A page for your guests', body: 'Before the party, guests see a countdown, a trivia teaser and can start requesting songs.' },
    ],
  },
  afterRecap: {
    heading: 'The party doesn’t end at last call',
    body: 'The next morning you get a recap of the whole night, password-protected if you like.',
    bullets: ['Trivia champions and final leaderboard', 'The most-requested songs of the night', 'A shareable “Your night” card for every guest'],
  },
  testimonials: [
    { quote: 'Our guests are still talking about the trivia. My grandpa’s table won and he hasn’t let anyone forget it.', name: 'Maya & Daniel', event: 'Wedding, Dripping Springs' },
    { quote: 'Nobody hovered over the DJ booth asking for songs. They just requested from their phones and the floor never emptied.', name: 'Priya & Sam', event: 'Wedding, Austin' },
    { quote: 'The recap page was the best surprise. We read it on the drive to our honeymoon.', name: 'Jess & Tom', event: 'Wedding, Wimberley' },
  ],
  faq: [
    { q: 'Do our guests need to download an app?', a: 'No. They scan a QR code on their table or type a short code. It works in any phone browser.' },
    { q: 'What if older guests don’t use smartphones?', a: 'Everything is optional. Tables play trivia together, so one phone per table is plenty, and the big screen keeps everyone in the loop.' },
    { q: 'Can we block songs we don’t want played?', a: 'Yes. Your do-not-play list comes from the planning questionnaire, and every request goes through your DJ before it plays.' },
    { q: 'Is our recap private?', a: 'You choose. Recaps can be password-protected and shared only with your guests.' },
    { q: 'Do we have to write the trivia ourselves?', a: 'You can, and it’s the best part. We’ll also suggest questions and help you fill the gaps.' },
  ],
  closingCta: {
    heading: 'Let’s make your night one they play along with.',
    sub: 'Dates for next season are filling up.',
    ctaLabel: 'Check your date',
  },
}

const sites: Record<string, SiteContent> = { demo: demoSite }

export function getSiteContent(slug: string): SiteContent | null {
  return sites[slug] ?? null
}

export const siteSlugs = Object.keys(sites)
