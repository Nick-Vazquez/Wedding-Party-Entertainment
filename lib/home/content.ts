import type { GuestFeatureKey } from '@/lib/site/siteContent'

// ---- 9a: hero, problem, guestFeatures, hostFeatures ----

export const hero = {
  eyebrow: 'Early access for working DJs',
  headline: 'The DJ their guests talk about.',
  sub: 'Trivia, requests and a recap, run from your phone. Guests just scan.',
  ctaNote: 'No app for guests. No spam. One email when your spot opens.',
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
