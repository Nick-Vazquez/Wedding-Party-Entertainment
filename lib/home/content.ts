import type { GuestFeatureKey } from '@/lib/site/siteContent'

// ---- 9a: hero, problem, guestFeatures, hostFeatures ----

export const hero = {
  eyebrow: 'Early access for working DJs',
  headline: 'The DJ their guests talk about.',
  sub: 'Trivia, requests and a recap, run from your phone. Guests just scan.',
  ctaNote: "No app for guests. No spam. We'll reach out when your spot opens.",
} as const

export const problem = {
  eyebrow: 'The booth, honestly',
  heading: 'Great sets are not what gets you rebooked.',
  items: [
    {
      title: 'The crowded booth',
      body: 'Request slips, shouted song names, a cousin leaning over your laptop. You are mixing and doing crowd control at the same time.',
    },
    {
      title: 'The dead dinner hour',
      body: 'Ninety minutes of background music while guests stare at their phones. Nobody remembers it, including the couple.',
    },
    {
      title: 'Compared on price',
      body: 'Couples line up five DJs in a spreadsheet and sort by the number. Nothing about your night is visible until it is too late.',
    },
  ],
} as const

export type GuestFeatureCopy = { key: GuestFeatureKey; moment: string; title: string; body: string }

export const guestFeatures: {
  eyebrow: string
  heading: string
  sub: string
  items: GuestFeatureCopy[]
} = {
  eyebrow: 'What your guests get',
  heading: 'One scan. The whole room is playing.',
  sub: 'No download, no account. Guests open a link from the QR code and are in.',
  items: [
    { key: 'tableFinder', moment: 'Arrival', title: 'Find your table', body: 'Guests look up their name and see their seat. The coat-check line gets shorter.' },
    { key: 'trivia', moment: 'Dinner', title: 'Live trivia', body: 'Questions about the couple, scored by table. Dinner hour becomes the part people mention.' },
    { key: 'requests', moment: 'Dance floor', title: 'Song requests', body: 'Guests search and upvote. You see what the room wants without a single shoulder tap.' },
    { key: 'bigScreen', moment: 'Between sets', title: 'Big-screen display', body: 'Leaderboards and prompts on the venue screen, driven from your phone.' },
    { key: 'recap', moment: 'Next morning', title: 'Personal recap', body: 'Every guest gets their night in a link: their requests, their trivia finish, your name on it.' },
  ],
}

export const hostFeatures = {
  eyebrow: 'What you get',
  heading: 'Run the night from your phone.',
  sub: 'The guest side is the show. This is the control surface behind it.',
  items: [
    { title: 'One-tap accept', body: 'Approve a request and it lands in your Spotify queue. Skip the ones that do not fit.', tag: 'queue' },
    { title: 'Planning questionnaire', body: 'Couples fill in must-plays, do-not-plays and the timeline before the day. You show up prepared.', tag: 'plan' },
    { title: 'Big-screen display', body: 'Put trivia, leaderboards and the request board on the venue screen. No extra software.', tag: 'display' },
    { title: 'Your branding on every guest screen', body: 'Your name and look on everything guests touch, not ours.', tag: 'brand' },
    { title: 'Post-event recap', body: 'A shareable summary for the couple and guests that keeps your name in front of the next booking.', tag: 'recap' },
  ],
} as const

// ---- 9b: sitePreview, steps, earlyAccess, faq ----

export const sitePreview = {
  eyebrow: 'A site that sells you',
  heading: 'Every DJ gets a booking site that shows the night.',
  sub: 'Couples see what their guests will actually do, with your name on it, before they compare you on price.',
  ctaLabel: 'See a live example',
  href: '/site/demo',
} as const

export const steps = {
  eyebrow: 'Your night in 3 steps',
  heading: 'Setup is the easy part.',
  items: [
    { title: 'Create the event', body: 'Add the couple, the date and the guest list. Pick which features run on the night.' },
    { title: 'Print the QR', body: 'One code for the venue: on tables, at the door, or on the big screen. Guests scan and they are in.' },
    { title: 'Run the night', body: 'Accept requests, start trivia and cue the big screen from your phone. The recap goes out after.' },
  ],
} as const

export const earlyAccess = {
  eyebrow: 'Early access',
  heading: 'We are building this with DJs.',
  body: 'This is an early product, not a finished one. We are onboarding working DJs in small groups and shaping what comes next around how you actually run a room.',
  nextHeading: 'Coming next',
  next: [
    { title: 'Your own domain', body: 'Put your booking site on your own address.' },
    { title: 'DJ software integration', body: 'Connect to the software you already perform with.' },
  ],
} as const

export const faq = {
  eyebrow: 'FAQ',
  heading: 'Questions DJs ask first.',
  items: [
    { q: 'Do guests need to install an app?', a: 'No. Guests scan the QR code and everything runs in their phone browser. No download and no account.' },
    { q: 'Do I need Spotify?', a: 'For queueing, yes, today. Accepted requests go straight into your Spotify queue. Everything else works without it.' },
    { q: 'Does it work with my DJ software?', a: 'Not yet. Integration with DJ software is on the roadmap. Tell us which one you use when you join the waitlist.' },
    { q: 'Is my data mine?', a: 'Yes. Your events, guest lists and requests belong to you, and you decide what couples and guests see.' },
  ],
} as const
