import type { SiteBusiness, SiteContent } from '@/lib/site/siteContent'
import { GuestScreen, PhoneFrame } from './GuestScreens'

// Italicize the last sentence of the headline for editorial contrast.
function splitHeadline(h: string): [string, string] {
  const parts = h.match(/[^.!?]+[.!?]+\s*/g)
  if (!parts || parts.length < 2) return [h, '']
  const last = parts.pop()!.trim()
  return [parts.join('').trim(), last]
}

export function Hero({ hero, business }: { hero: SiteContent['hero']; business: SiteBusiness }) {
  const [lead, accent] = splitHeadline(hero.headline)
  return (
    <section id="top" className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(60% 50% at 80% 20%, oklch(0.83 0.13 78 / 0.18), transparent 70%), radial-gradient(50% 50% at 10% 80%, oklch(0.6 0.2 300 / 0.2), transparent 70%), radial-gradient(oklch(1 0 0 / 0.07) 1px, transparent 1px)',
          backgroundSize: 'auto, auto, 24px 24px',
        }}
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-16 sm:px-8 md:pb-28 md:pt-24 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <p className="mb-6 text-xs font-medium uppercase tracking-[0.22em] text-primary">{hero.eyebrow}</p>
          <h1 className="font-display text-5xl leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
            {lead}
            {accent && (
              <>
                {' '}
                <em className="text-primary">{accent}</em>
              </>
            )}
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">{hero.sub}</p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <a
              href={business.bookingUrl}
              className="rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:brightness-110"
            >
              {hero.ctaLabel}
            </a>
            <a href="#the-night" className="text-sm font-medium text-foreground/80 transition hover:text-primary">
              See the night <span aria-hidden>↓</span>
            </a>
          </div>
        </div>
        <div aria-hidden className="relative mx-auto h-[26rem] w-full max-w-sm sm:h-[30rem]">
          <div className="absolute left-0 top-10 -rotate-6 scale-90 opacity-90">
            <PhoneFrame>
              <GuestScreen kind="trivia" />
            </PhoneFrame>
          </div>
          <div className="absolute right-0 top-0 rotate-3">
            <PhoneFrame>
              <GuestScreen kind="tableFinder" />
            </PhoneFrame>
          </div>
        </div>
      </div>
    </section>
  )
}
